import asyncio
import logging
import re
from contextvars import ContextVar
from dataclasses import replace
from typing import Optional, List, Dict, Any
from sqlalchemy import text
from core.dependencies import deps, SessionLocal
from langchain.tools import tool
from pydantic import BaseModel, Field
from tools.analysis.fetch import resolve_document_content, UNVERIFIED_NOTE

from api.models.users import Users
from api.models.enums.docs import ClearanceLevel, get_subordinate_clearance_levels
from tools.access.permissions import (
    active_clearance_levels,
    current_access_principal,
    current_allowed_clearance,
    principal_sql_clause,
    get_user_clearance_levels,
    scope_to_targets,
)
from core.configurations import app_settings
from rag.reranker import reranker
from rag.classification.labels import DOC_TYPES

logger = logging.getLogger(__name__)


class SearchUnavailableError(RuntimeError):
    """BOTH retrieval methods failed (embedding service AND keyword search).

    Different from "nothing found": without this, a broken search returned [] and the agent
    told the user the document does not exist. Tools catch this and say "search unavailable".
    """


SEARCH_UNAVAILABLE_MESSAGE = (
    "Search is temporarily unavailable (the search service failed). "
    "Do NOT tell the user the document does not exist. Tell them search is unavailable "
    "and to try again later."
)

# Request-scoped context variables for pre-retrieval authorization
current_user_context: ContextVar[Optional[Users]] = ContextVar("current_user_context", default=None)

MAX_SEARCH_OUTPUT_CHARS = 6000   # ~1,500 tokens max for search_documents
MAX_PARENT_CHARS = 3000          # ~750 tokens max for fetch_parent_context
MAX_FETCH_DOC_CHARS = 6000       # ~1,500 tokens max for fetch_document_content

DOC_TYPE_ALIASES = {
    "leave": "leaves",
    "memo": "communication",
    "memorandum": "communication",
    "letter": "communication",
}


def normalize_doc_type(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    key = value.strip().lower().replace("-", " ").replace(" ", "_")
    key = DOC_TYPE_ALIASES.get(key, key)
    if key not in DOC_TYPES:
        logger.info(f"[Search] Ignoring unknown doc_type filter '{value}'")
        return None          # unknown type: search without the filter instead of returning nothing
    return key

async def resolve_authorized_version_ids(
    allowed_clearance_levels: list[str],
    include_historical: bool = False,
    document_ids: Optional[List[int]] = None,
    doc_type: Optional[str] = None,
    year: Optional[int] = None,
) -> list[int]:
    """
    Resolves the exact set of authorized document_version IDs before any retrieval occurs.
    If the user lacks authorization or no versions match, returns an empty list, immediately
    blocking any downstream search.
    """
    principal = current_access_principal.get()
    if principal is None:
        return []
    requested = {level.lower() for level in allowed_clearance_levels}
    principal = replace(principal, levels=tuple(level for level in principal.levels if level in requested))
    if not principal.levels:
        return []
    access_clause, access_params = principal_sql_clause(principal)

    sql = f"""
        SELECT dv.id
        FROM document_version dv
        JOIN documents d ON dv.document_id = d.id
        WHERE ({access_clause})
          AND dv.status = 'indexed'
          AND (:include_historical = true OR dv.is_current = true)
    """
    params: dict[str, Any] = {
        **access_params,
        "include_historical": include_historical,
    }

    if document_ids:
        sql += " AND d.id = ANY(:doc_ids)"
        params["doc_ids"] = document_ids

    if doc_type:
        sql += " AND dv.doc_type = :doc_type"
        params["doc_type"] = doc_type

    if year:
        sql += " AND EXTRACT(YEAR FROM d.series_years) = :year"
        params["year"] = year

    try:
        async with SessionLocal() as session:
            result = await session.execute(text(sql), params)
            return [row[0] for row in result.fetchall()]
    except Exception as e:
        logger.error(f"[PreRetrievalAuth] Error resolving authorized version scope: {e}")
        return []


# ============================================================================
# 2. LEXICAL RETRIEVAL (PostgreSQL Full-Text Search + Trigram Code Matching)
# Receives the pre-retrieval authorization scope (:authorized_version_ids).
# ============================================================================

async def search_lexical_chunks(
    query: str,
    top_k: int = 10,
    authorized_version_ids: Optional[List[int]] = None,
    
) -> list[dict[str, Any]]:
    """
    Performs fast lexical retrieval combining:
    1. ts_rank for natural language keyword matching (PostgreSQL FTS)
    2. ILIKE / Trigram matching for exact codes (e.g. DV-2026-00128, AO No. 14, 1011-02-03)
    Scoped strictly to pre-authorized version IDs.
    """
    clean_query = query.strip()
    if not clean_query or not authorized_version_ids:
        return []

    # Check if query contains an alphanumeric identifier pattern (e.g. DV-2026-00128, AO No. 14)
    has_code_pattern = bool(re.search(r"[A-Za-z0-9]+[-_/\s]?[0-9]+", clean_query))

    # Why the outer SELECT: Postgres lets ORDER BY use a column alias on its own (ORDER BY fts_rank),
    # but NOT inside an expression (fts_rank + meta_rank -> "column fts_rank does not exist").
    # Wrapping the query makes fts_rank/meta_rank real columns of "ranked", so the outer ORDER BY can add them.
    sql = """
        SELECT * FROM (
            SELECT
                dc.id,
                dc.content,
                dc.chunk_index,
                dc.page_number,
                dc.parent_chunk_id,
                dc.metadata as chunk_metadata,
                ts_rank(dc.search_vector, plainto_tsquery('english', :query)) as fts_rank,
                ts_rank(
                    to_tsvector(
                        'english',
                        coalesce(d.title, '') || ' ' ||
                        coalesce(d.department_order, '') || ' ' ||
                        coalesce(dv.file_name, '')
                    ),
                    plainto_tsquery('english', :query)
                ) as meta_rank,
                dv.version_number,
                dv.is_current,
                d.clearance_level::text as clearance_level
            FROM document_chunks dc
            JOIN document_version dv ON dc.document_version_id = dv.id
            JOIN documents d ON dv.document_id = d.id
            WHERE dc.document_version_id = ANY(:version_ids)
              AND (
                  dc.search_vector @@ plainto_tsquery('english', :query)
                  OR (:has_code AND dc.content ILIKE :code_query)
                  OR (
                      dc.chunk_index < 3
                      AND to_tsvector(
                          'english',
                          coalesce(d.title, '') || ' ' ||
                          coalesce(d.department_order, '') || ' ' ||
                          coalesce(dv.file_name, '')
                      ) @@ plainto_tsquery('english', :query)
                  )
              )
        ) AS ranked
        ORDER BY (ranked.fts_rank + ranked.meta_rank) DESC, ranked.chunk_index ASC
        LIMIT :limit
        """
    
    params: dict[str, Any] = {
        "query": clean_query,
        "has_code": has_code_pattern,
        "code_query": f"%{clean_query}%",
        "version_ids": authorized_version_ids,
        "limit": top_k,
    }

    # No try/except here on purpose: a failure must reach search_documents, which decides between
    # "keyword search is down, use vectors only" and "all search is down" (see SearchUnavailableError).
    # Swallowing it here is what hid the broken ORDER BY above for so long.
    async with SessionLocal() as session:
        result = await session.execute(text(sql), params)
        rows = result.mappings().all()

    formatted = []
    for r in rows:
        meta = r["chunk_metadata"] or {}
        formatted.append({
            "content": r["content"],
            "document_id": meta.get("document_id"),
            "document_version_id": meta.get("document_version_id"),
            "version_number": r.get("version_number") or meta.get("version_number", 1),
            "is_current": bool(r.get("is_current", True)),
            "chunk_id": str(meta.get("chunk_id", r["id"])),
            "file_name": meta.get("file_name", "Unknown"),
            "clearance_level": r.get("clearance_level") or meta.get("clearance_level", "public"),
            "page_number": r["page_number"] or meta.get("page_number"),
            "section_title": meta.get("section_title", ""),
            "chunk_type": meta.get("chunk_type", "paragraph"),
            "parent_chunk_id": r.get("parent_chunk_id") or meta.get("parent_chunk_id"),
            "lexical_score": float(r["fts_rank"] or 0.0),
            "doc_type": meta.get("doc_type", "unknown"),
        })
    return formatted


# ============================================================================
# 3. RECIPROCAL RANK FUSION (RRF)
# ============================================================================

def reciprocal_rank_fusion(
    vector_results: list[dict[str, Any]],
    lexical_results: list[dict[str, Any]],
    k: int = 60,
    top_k: int = 5,
) -> list[dict[str, Any]]:
    """
    Standard Reciprocal Rank Fusion (RRF) algorithm:
    RRF_score(d) = sum(1 / (k + rank_i))
    Fuses dense vector results and sparse lexical results without requiring score calibration.
    Operates strictly over pre-authorized candidate sets.
    """
    rrf_scores: dict[str, float] = {}
    doc_lookup: dict[str, dict[str, Any]] = {}

    # Rank 1: Dense Vector Results
    for rank, doc in enumerate(vector_results, start=1):
        doc_key = f"{doc.get('document_version_id')}_{doc.get('chunk_id')}"
        doc_lookup[doc_key] = doc
        rrf_scores[doc_key] = rrf_scores.get(doc_key, 0.0) + (1.0 / (k + rank))

    # Rank 2: Lexical Results
    for rank, doc in enumerate(lexical_results, start=1):
        doc_key = f"{doc.get('document_version_id')}_{doc.get('chunk_id')}"
        if doc_key not in doc_lookup:
            doc_lookup[doc_key] = doc
        rrf_scores[doc_key] = rrf_scores.get(doc_key, 0.0) + (1.0 / (k + rank))

    # Sort merged documents by fused RRF score
    sorted_keys = sorted(rrf_scores.keys(), key=lambda x: rrf_scores[x], reverse=True)

    fused_results = []
    for key in sorted_keys[:top_k]:
        item = doc_lookup[key].copy()
        item["relevance_score"] = float(rrf_scores[key])
        fused_results.append(item)

    return fused_results


# ============================================================================
# 4. HYBRID DOCUMENT SEARCH (Dense + Lexical + RRF + Reranker)
# ============================================================================

async def search_documents(
    query: str,
    top_k: int = 5,
    allowed_clearance_level: Optional[List[str]] = None,
    include_historical: bool = False,
    document_ids: Optional[List[int]] = None,
    expand_parents: bool = False,
    user: Optional[Users] = None,
    doc_type: Optional[str] = None,
    year: Optional[int] = None,
) -> list[dict[str, Any]]:
    """
    Two-Stage Hybrid Search with Pre-Retrieval Authorization & Version Filtering:
    1. Pre-Retrieval Authorization Scope:
       - Resolves user's allowed clearance levels (e.g. SECRET -> [public, internal, confidential, secret])
       - Queries PostgreSQL to retrieve matching document_version IDs that are active (is_deleted=false),
         indexed (status='indexed'), and current (is_current=true, unless include_historical=True).
       - If no versions are authorized, immediately exits with [] (zero candidate leakage).
    2. Candidate Generation:
       - Dense pgvector search filtered by authorized_version_ids (~20 candidates)
       - Sparse lexical search filtered by authorized_version_ids (~20 candidates)
       - Reciprocal Rank Fusion (RRF fuses candidate sets into top ~20 candidates)
    3. Cross-Encoder Reranking:
       - Qwen3-Reranker deeply evaluates query <-> document cross-attention
       - Re-sorts candidates by semantic relevance score and prunes to top_k
    4. Context Expansion (Optional):
       - Attaches enclosing parent section text (~1,200 tokens) from PostgreSQL
    """
    clean_query = query.strip()
    if not clean_query:
        return []

    # 1. Resolve Clearance Levels (pre-retrieval authorization)
    if allowed_clearance_level is None:
        ctx_levels = current_allowed_clearance.get()
        if ctx_levels:
            effective_clearances = ctx_levels
        else:
            effective_user = user or current_user_context.get()
            effective_clearances = get_user_clearance_levels(effective_user)
    else:
        effective_clearances = allowed_clearance_level

    # Fail-secure default: at least public
    if not effective_clearances:
        effective_clearances = [ClearanceLevel.PUBLIC.value]

    # 2. Resolve Authorized Version IDs before running any search
    authorized_version_ids = await resolve_authorized_version_ids(
        allowed_clearance_levels=effective_clearances,
        include_historical=include_historical,
        document_ids=scope_to_targets(document_ids),   # @-targeted docs only, enforced in code
        doc_type=normalize_doc_type(doc_type),
        year=year,
    )

    if not authorized_version_ids:
        logger.info(f"[Search] Zero authorized document versions found for clearances: {effective_clearances}")
        return []

    candidate_pool = getattr(app_settings, "RERANKER_CANDIDATE_POOL", 20)

    # 3. Candidate Generation: Both Vector and Lexical searches receive the pre-retrieval filter
    vector_filter: Dict[str, Any] = {
        "document_version_id": {"$in": authorized_version_ids},
    }

    # Each half returns (results, ok). ok=False means it FAILED, which is different from
    # "worked but found nothing" (ok=True, []). Only a real failure of BOTH halves is an error.
    async def _dense_search() -> tuple[list, bool]:
        """Dense (vector) candidates. Needs the embedding service (Ollama or Cloudflare)."""
        try:
            results = await deps.vector_store.asimilarity_search_with_score(
                query=clean_query,
                k=candidate_pool,
                filter=vector_filter,
            )
            return results, True
        except Exception as e:
            logger.warning(f"[Search] Dense retrieval unavailable ({type(e).__name__}: {e})")
            return [], False

    async def _lexical_search() -> tuple[list, bool]:
        """Lexical (keyword) candidates from Postgres full-text search."""
        try:
            results = await search_lexical_chunks(
                query=clean_query,
                top_k=candidate_pool,
                authorized_version_ids=authorized_version_ids,
            )
            return results, True
        except Exception:
            logger.exception("[Search] Lexical retrieval failed")   # full traceback: never hide this again
            return [], False

    (vector_raw, dense_ok), (lexical_results, lexical_ok) = await asyncio.gather(
        _dense_search(), _lexical_search()
    )

    if not dense_ok and not lexical_ok:
        raise SearchUnavailableError("Both dense (embedding) and lexical (keyword) retrieval failed.")
    if not dense_ok or not lexical_ok:
        working = "lexical-only" if lexical_ok else "dense-only"
        logger.warning(f"[Search] Degraded search: {working} results for query '{clean_query[:80]}'")

    # Format vector results
    vector_results = []
    for doc, score in vector_raw:
        vector_results.append({
            "content": doc.page_content,
            "document_id": doc.metadata.get("document_id"),
            "document_version_id": doc.metadata.get("document_version_id"),
            "version_number": doc.metadata.get("version_number", 1),
            "is_current": doc.metadata.get("is_current", True),
            "chunk_id": str(doc.metadata.get("chunk_id", "")),
            "file_name": doc.metadata.get("file_name", "Unknown"),
            "clearance_level": doc.metadata.get("clearance_level", "public"),
            "page_number": doc.metadata.get("page_number"),
            "section_title": doc.metadata.get("section_title", ""),
            "chunk_type": doc.metadata.get("chunk_type", "paragraph"),
            "parent_chunk_id": doc.metadata.get("parent_chunk_id"),
            "vector_score": float(score),

            "doc_type": doc.metadata.get("doc_type", "unknown"),

        })

    # 4. Reciprocal Rank Fusion (RRF) across Pre-Authorized Dense + Lexical Candidate Sets
    if not lexical_results:
        fused_candidates = vector_results[:candidate_pool]
        for v in fused_candidates:
            v["relevance_score"] = v.get("vector_score", 0.0)
    else:
        fused_candidates = reciprocal_rank_fusion(
            vector_results=vector_results,
            lexical_results=lexical_results,
            k=60,
            top_k=candidate_pool,
        )

    # 5. Stage 2 Reranking: Qwen3-Reranker Deep Cross-Attention
    reranked = await reranker.rerank(
        query=clean_query,
        candidates=fused_candidates,
        top_k=top_k,
    )

    # 6. Optional Context Expansion: Attach Enclosing Parent Section
    if expand_parents:
        reranked = await expand_chunks_with_parent_context(reranked)

    return reranked


# ============================================================================
# 4. PARENT CONTEXT EXPANSION (Parent-Child Resolution)
# ============================================================================

async def fetch_parent_context(
    document_version_id: int,
    parent_chunk_id: str,
) -> Optional[dict[str, Any]]:
    """
    Fetches the enclosing parent section (~1,200 tokens) from PostgreSQL.
    Enables the Document Analysis Agent to expand from a precise child chunk
    to the full surrounding parent context.
    """
    allowed = await resolve_authorized_version_ids(
        active_clearance_levels(),
        include_historical=True,
        document_ids=scope_to_targets(None),
    )
    if document_version_id not in allowed:
        return None

    sql = """
        SELECT parent_id, section_title, content, page_number, token_count, metadata
        FROM document_parent_chunks
        WHERE document_version_id = :version_id AND parent_id = :parent_id
        LIMIT 1
    """
    try:
        async with SessionLocal() as session:
            result = await session.execute(text(sql), {
                "version_id": document_version_id,
                "parent_id": parent_chunk_id,
            })
            row = result.mappings().first()
            if row:
                return dict(row)
    except Exception as e:
        print(f"[ParentContext] Error fetching parent {parent_chunk_id}: {e}")
    return None


async def expand_chunks_with_parent_context(
    chunks: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Enriches retrieved child chunks with their enclosing parent section text (~1,200 tokens)."""
    for c in chunks:
        v_id = c.get("document_version_id")
        p_id = c.get("parent_chunk_id")
        if v_id and p_id:
            parent_data = await fetch_parent_context(v_id, p_id)
            if parent_data:
                c["parent_content"] = parent_data.get("content")
                c["parent_title"] = parent_data.get("section_title")
                c["parent_tokens"] = parent_data.get("token_count")
    return chunks


async def get_unverified_version_ids(version_ids: list[int]) -> set[int]:

    if not version_ids:
        return set()
    sql = """
        SELECT id FROM document_version
        WHERE id = ANY(:ids)
            AND needs_text_review = true
            AND text_verified = false
        """

    try:
        async with SessionLocal() as session:
            result = await session.execute(text(sql), {"ids": version_ids})
            return {row[0] for row in result.fetchall()}
    except Exception as e:
        logger.warning(f"[Search] Could not check text verification ({e}); treating results as unverified")
        return set(version_ids)

def _version_id(item: dict) -> int | None:
    try:
        return int(item.get("document_version_id"))
    except (TypeError, ValueError):
        return None

class SearchDocumentsInput(BaseModel):
    query: str = Field(
        description="Natural language search query, document code (e.g. DV-2026-00128, AO No. 14), or policy terms to find."
    )
    top_k: int = Field(
        default=4,
        description="The maximum number of high-precision document excerpts to retrieve after reranking. Default is 4 (range: 1-6)."
    )
    include_historical: bool = Field(
        default=False,
        description="Whether to include previous/historical document versions. Defaults to False (only searches current versions)."
    )
    expand_parents: bool = Field(
        default=True,
        description="Include enclosing parent section (~1,200 tokens each). Defaults to True. Set False for concise excerpts."
    )
    document_ids: Optional[List[int]] = Field(
        default=None,
        description="Optional list of specific document IDs to restrict search to."
    )
    doc_type: Optional[str] = Field(
        default=None,
        description=(
            "Optional document type filter. One of: clearance, communication, leaves, other. "
            "Use only when the user names a document type."
        ),
    )
    year: Optional[int] = Field(
        default=None,
        description="Optional 4-digit year filter (e.g. 2024). Use only when the user names a year.",
    )


class FetchParentContextInput(BaseModel):
    document_version_id: int = Field(
        description="The document version ID the child chunk belongs to."
    )
    parent_chunk_id: str = Field(
        description="The parent chunk ID (e.g. 'P001') to retrieve full section context for."
    )


class FetchDocumentInput(BaseModel):
    document_ref: str = Field(
        description="The document ID (e.g '5') or title/file name to fetch full readable text for."
    )


@tool(
    "search_documents",
    description="Two-stage hybrid search internal documents: dense + lexical candidate generation (~20), RRF, Qwen cross-encoder reranking (top ~5-8), and parent context expansion with pre-retrieval clearance and version filtering.",
    args_schema=SearchDocumentsInput,
    response_format="content_and_artifact",   # returns (text, sources)
)
async def search_document_tool(
    query: str,
    top_k: int = 4,
    include_historical: bool = False,
    expand_parents: bool = True,
    document_ids: Optional[List[int]] = None,
    doc_type: Optional[str] = None,
    year: Optional[int] = None,
) -> tuple[str, list[dict]]:
    top_k = max(1, min(int(top_k or 4), 6))

    try:
        results = await search_documents(
            query=query,
            top_k=top_k,
            include_historical=include_historical,
            expand_parents=expand_parents,
            document_ids=document_ids,
            doc_type=doc_type,
            year=year,
        )
    except SearchUnavailableError:
        return SEARCH_UNAVAILABLE_MESSAGE, []   # search broke: never report this as "not found"
    if not results:
        return f"No relevant documents found matching query: '{query}'.", []

    unverified = await get_unverified_version_ids(
        [vid for vid in (_version_id(i) for i in results) if vid is not None]
    )

    output: list[str] = []
    sources: list[dict] = []
    seen_parents: set[tuple[int | None, str]] = set()
    used_chars = 0


    for idx, item in enumerate(results, 1):
        vid = _version_id(item)
        pid = item.get("parent_chunk_id")
        page_info = f" | Page: {item.get('page_number')}" if item.get("page_number") else ""
        type_info = f" | Type: {item.get('chunk_type')}" if item.get("chunk_type") else ""
        section_info = f" | Section: {item.get('section_title')}" if item.get("section_title") else ""
        parent_info = f" | Parent ID: {pid}" if pid else ""

        is_cur = item.get("is_current", True)
        version_status = "Current" if is_cur else "Historical"
        v_num = item.get("version_number", 1)

        score_val = item.get("rerank_score", item.get("relevance_score", 0.0))
        score_type = "Rerank Score" if "rerank_score" in item else "RRF Score"
        warning = f"{UNVERIFIED_NOTE}\n" if vid in unverified else ""

        # Never print both child and enclosing parent; deduplicate shared parents
        parent_content = item.get("parent_content")
        parent_key = (vid, str(pid)) if pid else None
        if expand_parents and parent_content:
            if parent_key and parent_key in seen_parents:
                body = f"Content:\n{item.get('content')}\n[Parent {pid} already shown above]\n"
            else:
                if parent_key:
                    seen_parents.add(parent_key)
                body = (
                    f"[Enclosing Parent Context: {item.get('parent_title', 'Untitled')}]\n"
                    f"{parent_content[:MAX_PARENT_CHARS]}\n"
                )
        else:
            body = f"Content:\n{item.get('content')}\n"

        block = (
            f"[{idx}] File: {item.get('file_name', 'Unknown')}{page_info}{type_info}{section_info}{parent_info} ({score_type}: {score_val:.4f})\n"
            f"Document ID: {item.get('document_id')} | Version ID: {vid} | Doc Type: {item.get('doc_type', 'unknown')} | Version: v{v_num} ({version_status}) | Clearance: {item.get('clearance_level', 'public')}\n"
            f"{warning}{body}"
        )

        remaining = MAX_SEARCH_OUTPUT_CHARS - used_chars
        if remaining <= 200:
            break
        if len(block) > remaining:
            block = block[:remaining] + "\n[...truncated to fit token budget]"

        output.append(block)
        used_chars += len(block)
        sources.append({
            "document_id": item.get("document_id"),
            "document_version_id": item.get("document_version_id"),
            "file_name": item.get("file_name"),
            "page_number": item.get("page_number"),
            "chunk_id": item.get("chunk_id"),
            "score": float(item.get("rerank_score", item.get("relevance_score", 0.0))),
        })

    return "\n---\n".join(output), sources


@tool("fetch_parent_context", description="Retrieve the full enclosing parent section for a child chunk to obtain surrounding context.", args_schema=FetchParentContextInput)
async def fetch_parent_context_tool(document_version_id: int, parent_chunk_id: str) -> str:
    parent = await fetch_parent_context(document_version_id, parent_chunk_id)
    if not parent:
        return f"No parent context found for document version {document_version_id}, parent_id '{parent_chunk_id}'."
    content = parent.get("content") or ""
    if len(content) > MAX_PARENT_CHARS:
        content = content[:MAX_PARENT_CHARS] + "\n[...parent section truncated]"
    return (
        f"## Parent Section: {parent.get('section_title', 'Untitled')} (ID: {parent.get('parent_id')}, Tokens: {parent.get('token_count')})\n\n"
        f"{content}"
    )


@tool("fetch_document_content", description="Retrieve the full text content and metadata of a specific document by its ID or title.", args_schema=FetchDocumentInput)
async def fetch_document_content_tool(document_ref: str) -> str:
    title, text = await resolve_document_content(document_ref)
    if not text or not text.strip():
        return f"Document '{document_ref}' was not found or contains no readable text."

    truncated_note = ""
    if len(text) > MAX_FETCH_DOC_CHARS:
        text = text[:MAX_FETCH_DOC_CHARS]
        truncated_note = f"\n\n[Note: Document truncated to first {MAX_FETCH_DOC_CHARS} characters.]"

    return f"## Document Title: {title}\n\nContent:\n{text}{truncated_note}"


async def vector_search_users(
    query: str,
    user: Users,
    top_k: int = 5,
    include_historical: bool = False,
    document_ids: Optional[List[int]] = None,
):
    allowed_clearances = get_user_clearance_levels(user) 

    return await search_documents(
        query=query,
        top_k=top_k,
        allowed_clearance_level=allowed_clearances,
        include_historical=include_historical,
        document_ids=document_ids,
        user=user,
    )




