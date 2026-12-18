import logging
import re
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response
from pydantic import ValidationError
from sqlalchemy import (
    ColumnElement, String, and_, case, cast, delete, exists, false, func, literal,
    or_, select, true, union_all, update,
)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.sql.selectable import CTE, CompoundSelect, FromClause

from api.models.document import (
    DocumentCategory,
    DocumentChunks,
    DocumentExtractions,
    DocumentModel,
    DocumentTag,
    DocumentTagAssignments,
    DocumentVersion,
)
from api.models.enums.docs import ClearanceLevel
from api.models.saved_search import SAVED_SEARCH_NAME_CONSTRAINT, SavedSearch
from api.models.users import Users
from api.schema.search_schema import (
    FacetOption,
    FacetRequest,
    FacetResponse,
    HighlightSpan,
    MatchesRequest,
    MatchesResponse,
    Passage,
    SavedSearchCreate,
    SavedSearchResponse,
    SavedSearchUpdate,
    SearchFilters,
    SearchRequest,
    SearchResponse,
    SearchResult,
    SearchTag,
)
from core.dependencies import get_db
from core.security import get_current_active_user, get_user_permissions
from tools.access.permissions import (
    READ_ALL_DOCUMENTS,
    READ_PUBLIC_DOCUMENTS,
    has_permission,
    visible_document_filters,
)


router = APIRouter(prefix="/search", tags=["Document Search"])
logger = logging.getLogger(__name__)
MAX_SAVED_SEARCHES = 100
FACET_FIELDS = ("category_id", "clearance", "cabinet", "file_type", "status", "doc_type")
_HIGHLIGHT_START = "\x02"
_HIGHLIGHT_END = "\x03"
_HEADLINE_OPTIONS = (
    f"StartSel={_HIGHLIGHT_START}, StopSel={_HIGHLIGHT_END}, "
    'MaxFragments=2, MaxWords=25, MinWords=10, ShortWord=2, FragmentDelimiter=" … "'
)
_OCR_UNCERTAINTY = re.compile(r"\[\?([^\]\r\n]*?)\??\]")
_EXCERPT_EDGE_CHARS = " \t\r\n\v\f\u00a0·"
Database = Annotated[AsyncSession, Depends(get_db)]
ActiveUser = Annotated[Users, Depends(get_current_active_user)]
ResourceId = Annotated[int, Path(gt=0)]


def _source_visibility(user: Users) -> ColumnElement[bool]:
    """Apply the shared clearance policy to every search surface."""
    permissions = get_user_permissions(user)
    owner = DocumentModel.created_by_id == user.id
    public = (
        DocumentModel.clearance_level == ClearanceLevel.PUBLIC
        if has_permission(permissions, READ_PUBLIC_DOCUMENTS)
        else false()
    )
    grant = true() if has_permission(permissions, READ_ALL_DOCUMENTS) else or_(owner, public)
    return and_(*visible_document_filters(user), grant)


def _eligible_documents(
    user: Users, filters: SearchFilters, *, filter_facets: bool = False
) -> CTE:
    extension = func.ltrim(func.lower(DocumentVersion.file_extension), ".")
    file_type = case(
        (extension == "pdf", "pdf"),
        (extension.in_(("doc", "docx")), "docx"),
        (extension.in_(("xls", "xlsx", "csv")), "xlsx"),
        else_="other",
    )
    raw_status = func.lower(DocumentVersion.status)
    processing_status = case(
        (raw_status == "indexed", "indexed"),
        (raw_status.startswith("failed"), "failed"),
        else_="processing",
    )
    cabinet = func.btrim(
        func.split_part(func.coalesce(DocumentModel.physical_shelf_location, ""), "•", 1)
    )

    # DISTINCT ON keeps one row per document even if older data has two current versions.
    sources = (
        select(
            DocumentModel.id.label("document_id"),
            DocumentVersion.id.label("version_id"),
            DocumentVersion.version_number,
            DocumentModel.title,
            DocumentModel.department_order.label("order_no"),
            DocumentModel.series_years.label("series_date"),
            DocumentModel.created_at,
            DocumentCategory.id.label("category_id"),
            DocumentCategory.name.label("category"),
            DocumentModel.clearance_level.label("clearance"),
            cabinet.label("cabinet"),
            DocumentModel.physical_shelf_location.label("shelf_location"),
            DocumentVersion.file_name,
            extension.label("file_extension"),
            DocumentVersion.file_size,
            file_type.label("file_type"),
            processing_status.label("status"),
            DocumentVersion.status.label("ingestion_stage"),
            DocumentVersion.doc_type,
        )
        .join(
            DocumentVersion,
            and_(
                DocumentVersion.document_id == DocumentModel.id,
                DocumentVersion.is_current.is_(True),
            ),
        )
        .join(DocumentCategory, DocumentCategory.id == DocumentModel.document_category_id)
        .where(_source_visibility(user))
        .distinct(DocumentModel.id)
        .order_by(
            DocumentModel.id,
            DocumentVersion.version_number.desc(),
            DocumentVersion.id.desc(),
        )
        .subquery()
    )

    query = select(sources)
    if filter_facets:
        query = query.where(*_facet_conditions(sources, filters).values())
    if filters.from_date is not None:
        query = query.where(sources.c.series_date >= filters.from_date)
    if filters.to_date is not None:
        query = query.where(sources.c.series_date <= filters.to_date)
    if filters.tag_id is not None:
        query = query.where(
            exists().where(
                DocumentTagAssignments.document_id == sources.c.document_id,
                DocumentTagAssignments.document_tag_id == filters.tag_id,
            )
        )
    return query.cte("eligible")


def _ranked_documents(request: FacetRequest, eligible: CTE) -> CTE:
    if not request.query:
        return select(
            eligible,
            literal("browse").label("match_type"),
            literal(0).label("match_count"),
            literal(0.0).label("score"),
        ).cte("ranked")

    query = request.query
    terms = func.websearch_to_tsquery("english", query)
    hits = (
        select(
            eligible.c.version_id,
            func.count().label("match_count"),
            func.max(func.ts_rank(DocumentChunks.search_vector, terms)).label("rank"),
        )
        .join(DocumentChunks, DocumentChunks.document_version_id == eligible.c.version_id)
        .where(
            eligible.c.status == "indexed",
            DocumentChunks.search_vector.bool_op("@@")(terms),
        )
        .group_by(eligible.c.version_id)
        .cte("content_hits")
    )

    # Metadata uses a literal substring, with SQL wildcard characters escaped.
    needle = query
    if query.startswith('"') and query.endswith('"') and query.count('"') == 2:
        needle = query[1:-1].strip()

    exact_reference = func.lower(func.btrim(eligible.c.order_no)) == needle.lower()
    metadata_match = false()
    if needle:
        metadata_match = or_(
            eligible.c.title.icontains(needle, autoescape=True),
            eligible.c.order_no.icontains(needle, autoescape=True),
            eligible.c.file_name.icontains(needle, autoescape=True),
            eligible.c.shelf_location.icontains(needle, autoescape=True),
            cast(eligible.c.series_date, String).icontains(needle, autoescape=True),
        )

    return (
        select(
            eligible,
            case(
                (exact_reference, "exact_reference"),
                (hits.c.version_id.is_not(None), "keyword"),
                else_="metadata",
            ).label("match_type"),
            func.coalesce(hits.c.match_count, 0).label("match_count"),
            (
                case((exact_reference, 4.0), (metadata_match, 1.0), else_=0.0)
                + func.coalesce(hits.c.rank, 0.0)
            ).label("score"),
        )
        .outerjoin(hits, hits.c.version_id == eligible.c.version_id)
        .where(or_(exact_reference, metadata_match, hits.c.version_id.is_not(None)))
        .cte("ranked")
    )


def _facet_conditions(source: FromClause, filters: SearchFilters) -> dict[str, ColumnElement[bool]]:
    return {
        field: source.c[field] == getattr(filters, field)
        for field in FACET_FIELDS
        if getattr(filters, field) is not None
    }


def _facet_statement(ranked: CTE, conditions: dict[str, ColumnElement[bool]]) -> CompoundSelect:
    statements = [
        select(
            literal("total").label("field"),
            literal(None, String).label("value"),
            literal(None, String).label("label"),
            func.count().label("count"),
        )
        .select_from(ranked)
        .where(*conditions.values())
    ]
    for field in FACET_FIELDS:
        value = ranked.c[field]
        label = ranked.c.category if field == "category_id" else value
        statements.append(
            select(
                literal(field).label("field"),
                cast(value, String).label("value"),
                cast(label, String).label("label"),
                func.count().label("count"),
            )
            .where(
                value.is_not(None),
                cast(value, String) != "",
                *(condition for name, condition in conditions.items() if name != field),
            )
            .group_by(value, label)
        )

    return union_all(*statements).order_by("field", "label", "value")


async def _facets(db: AsyncSession, request: FacetRequest, user: Users) -> FacetResponse:
    ranked = _ranked_documents(request, _eligible_documents(user, request.filters))
    conditions = _facet_conditions(ranked, request.filters)
    buckets: dict[str, list[FacetOption]] = {field: [] for field in FACET_FIELDS}
    total = 0
    rows = (await db.execute(_facet_statement(ranked, conditions))).mappings()
    for row in rows:
        if row["field"] == "total":
            total = row["count"]
        else:
            buckets[row["field"]].append(FacetOption.model_validate(row))
    return FacetResponse(total=total, facets=buckets)


def _parse_highlighted_excerpt(raw_headline: str) -> tuple[str, list[HighlightSpan]]:
    """Clean headline text and locate highlights in the cleaned UTF-16 string."""
    cleaned = _OCR_UNCERTAINTY.sub(r"\1", raw_headline)
    cleaned = re.sub(r":\s*\|\s*", ": ", cleaned)
    cleaned = re.sub(r"\s*\|\s*", " · ", cleaned)
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)

    characters: list[str] = []
    spans: list[tuple[int, int]] = []
    offset = 0
    start: int | None = None
    for character in cleaned:
        if character == _HIGHLIGHT_START:
            start = offset
        elif character == _HIGHLIGHT_END:
            if start is not None and start < offset:
                spans.append((start, offset))
            start = None
        else:
            characters.append(character)
            offset += 2 if ord(character) > 0xFFFF else 1

    text = "".join(characters)
    left_trimmed = text.lstrip(_EXCERPT_EDGE_CHARS)
    excerpt = left_trimmed.rstrip(_EXCERPT_EDGE_CHARS)
    # Every character stripped at either end is one UTF-16 code unit.
    left = len(text) - len(left_trimmed)
    right = offset - (len(left_trimmed) - len(excerpt))
    highlights = [
        HighlightSpan(start=max(start, left) - left, end=min(end, right) - left)
        for start, end in spans
        if max(start, left) < min(end, right)
    ]
    return excerpt, highlights


def _passage_page_number(page_number: int | None, metadata: str | None) -> int | None:
    if page_number is not None or not metadata:
        return page_number
    # Match the range of the integer column and avoid casting arbitrary JSON text.
    digits = metadata.lstrip("0")
    if 1 <= len(digits) <= 10 and digits.isascii() and digits.isdecimal():
        number = int(digits)
        if number <= 2_147_483_647:
            return number
    return None


async def _passages(
    db: AsyncSession,
    eligible: CTE,
    query: str,
    version_ids: list[int],
    offset: int,
    limit: int,
) -> dict[int, list[Passage]]:
    if not query or not version_ids:
        return {}

    terms = func.websearch_to_tsquery("english", query)
    rank = func.ts_rank(DocumentChunks.search_vector, terms)
    passages = (
        select(
            DocumentChunks.document_version_id.label("version_id"),
            DocumentChunks.id.label("chunk_id"),
            DocumentChunks.page_number,
            DocumentChunks.chunk_metadata["page_number"].as_string().label("meta_page_number"),
            DocumentChunks.chunk_metadata["section_title"].as_string().label("section_title"),
            DocumentChunks.content,
            func.row_number().over(
                partition_by=DocumentChunks.document_version_id,
                order_by=(rank.desc(), DocumentChunks.chunk_index, DocumentChunks.id),
            ).label("position"),
        )
        .join(eligible, eligible.c.version_id == DocumentChunks.document_version_id)
        .where(
            eligible.c.status == "indexed",
            eligible.c.version_id.in_(version_ids),
            DocumentChunks.search_vector.bool_op("@@")(terms),
        )
        .subquery()
    )
    headline = func.ts_headline(
        "english",
        func.translate(passages.c.content, _HIGHLIGHT_START + _HIGHLIGHT_END, "  "),
        terms,
        _HEADLINE_OPTIONS,
    )
    statement = (
        select(
            passages.c.version_id,
            passages.c.chunk_id,
            passages.c.page_number,
            passages.c.meta_page_number,
            passages.c.section_title,
            headline.label("headline"),
        )
        .where(passages.c.position > offset, passages.c.position <= offset + limit)
        .order_by(passages.c.version_id, passages.c.position)
    )

    results: dict[int, list[Passage]] = {}
    for row in (await db.execute(statement)).mappings():
        excerpt, highlights = _parse_highlighted_excerpt(row["headline"])
        passage = Passage(
            chunk_id=row["chunk_id"],
            section_title=row["section_title"],
            page_number=_passage_page_number(row["page_number"], row["meta_page_number"]),
            excerpt=excerpt,
            highlights=highlights,
        )
        results.setdefault(row["version_id"], []).append(passage)
    return results


async def _tags(db: AsyncSession, document_ids: list[int]) -> dict[int, list[SearchTag]]:
    if not document_ids:
        return {}
    statement = (
        select(
            DocumentTagAssignments.document_id,
            DocumentTag.id,
            DocumentTag.name,
            DocumentTag.color_code,
            DocumentTagAssignments.confidence_score.label("confidence"),
        )
        .join(DocumentTag, DocumentTag.id == DocumentTagAssignments.document_tag_id)
        .where(DocumentTagAssignments.document_id.in_(document_ids))
        .order_by(
            DocumentTagAssignments.document_id,
            DocumentTagAssignments.confidence_score.desc(),
            DocumentTag.id,
        )
    )
    results: dict[int, list[SearchTag]] = {}
    for row in (await db.execute(statement)).mappings():
        results.setdefault(row["document_id"], []).append(SearchTag.model_validate(row))
    return results


async def _extractions(
    db: AsyncSession, version_ids: list[int]
) -> dict[int, tuple[bool, float | None]]:
    if not version_ids:
        return {}
    statement = select(
        DocumentExtractions.document_version_id,
        DocumentExtractions.is_scanned,
        DocumentExtractions.ocr_score,
    ).where(DocumentExtractions.document_version_id.in_(version_ids))
    return {
        version_id: (is_scanned, ocr_score)
        for version_id, is_scanned, ocr_score in await db.execute(statement)
    }


@router.post("/documents", response_model=SearchResponse)
async def search_documents(
    request: SearchRequest, db: Database, user: ActiveUser
) -> SearchResponse:
    # The page can rank fewer rows because it applies every facet filter.
    eligible = _eligible_documents(user, request.filters, filter_facets=True)
    ranked = _ranked_documents(request, eligible)
    ordering = {
        "relevance": (ranked.c.score.desc(), ranked.c.series_date.desc()),
        "newest": (ranked.c.series_date.desc(),),
        "oldest": (ranked.c.series_date.asc(),),
        "title": (func.lower(ranked.c.title).asc(),),
    }
    page = (
        select(ranked)
        .order_by(*ordering[request.sort], ranked.c.document_id)
        .offset(request.offset)
        .limit(request.page_size + 1)
    )

    rows = (await db.execute(page)).mappings().all()
    page_rows = rows[:request.page_size]
    passages = await _passages(
        db,
        eligible,
        request.query,
        [row["version_id"] for row in page_rows if row["match_count"]],
        offset=0,
        limit=3,
    )
    tags = await _tags(db, [row["document_id"] for row in page_rows])
    extractions = await _extractions(db, [row["version_id"] for row in page_rows])
    facets = await _facets(db, request, user)
    next_offset = request.offset + request.page_size
    has_more = len(rows) > request.page_size and next_offset <= 10_000

    results = []
    for row in page_rows:
        version_id = row["version_id"]
        is_scanned, ocr_score = extractions.get(version_id, (False, None))
        results.append(
            SearchResult.model_validate({
                **row,
                "matches": passages.get(version_id, []),
                "tags": tags.get(row["document_id"], []),
                "is_scanned": is_scanned,
                "ocr_score": ocr_score,
            })
        )

    return SearchResponse(
        results=results,
        total=facets.total,
        facets=facets.facets,
        next_offset=next_offset if has_more else None,
        has_more=has_more,
    )


@router.post("/facets", response_model=FacetResponse)
async def search_facets(
    request: FacetRequest, db: Database, user: ActiveUser
) -> FacetResponse:
    return await _facets(db, request, user)


@router.post("/documents/{document_id}/matches", response_model=MatchesResponse)
async def document_matches(
    document_id: ResourceId, request: MatchesRequest, db: Database, user: ActiveUser
) -> MatchesResponse:
    eligible = _eligible_documents(user, SearchFilters())
    source = await db.scalar(
        select(eligible.c.version_id).where(
            eligible.c.document_id == document_id,
            eligible.c.version_id == request.version_id,
        )
    )
    if source is None:
        raise HTTPException(status_code=404, detail="Document version not found")

    by_version = await _passages(
        db, eligible, request.query, [source], request.offset, request.page_size + 1
    )
    rows = by_version.get(source, [])
    next_offset = request.offset + request.page_size
    has_more = len(rows) > request.page_size and next_offset <= 10_000
    return MatchesResponse(
        matches=rows[:request.page_size],
        next_offset=next_offset if has_more else None,
        has_more=has_more,
    )


@router.get("/saved", response_model=list[SavedSearchResponse])
async def list_saved_searches(
    db: Database,
    user: ActiveUser,
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
    offset: Annotated[int, Query(ge=0, le=10_000)] = 0,
) -> list[SavedSearchResponse]:
    statement = (
        select(SavedSearch)
        .where(SavedSearch.user_id == user.id)
        .order_by(SavedSearch.id.desc())
        .offset(offset)
        .limit(limit)
    )
    searches = []
    for row in await db.scalars(statement):
        try:
            searches.append(SavedSearchResponse.model_validate(row))
        except ValidationError:
            logger.warning("Skipping invalid saved search", extra={"saved_search_id": row.id})
    return searches


async def _rollback_name_conflict(db: AsyncSession, error: IntegrityError) -> None:
    await db.rollback()
    # asyncpg exposes the PostgreSQL diagnostic on the wrapped driver error.
    driver_error = error.orig.__cause__
    constraint = getattr(driver_error, "constraint_name", None)
    if constraint == SAVED_SEARCH_NAME_CONSTRAINT:
        raise HTTPException(
            status_code=409, detail="A saved search with this name already exists"
        ) from error


@router.post("/saved", response_model=SavedSearchResponse, status_code=201)
async def create_saved_search(
    request: SavedSearchCreate, db: Database, user: ActiveUser
) -> SavedSearchResponse:
    user_id = user.id
    # Serialize creates for this owner so concurrent requests cannot exceed the cap.
    await db.scalar(select(Users.id).where(Users.id == user_id).with_for_update(key_share=True))
    count = (await db.execute(
        select(func.count()).select_from(SavedSearch).where(SavedSearch.user_id == user_id)
    )).scalar_one()
    if count >= MAX_SAVED_SEARCHES:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Saved search limit reached")

    record = SavedSearch(user_id=user_id, **request.model_dump(mode="json"))
    db.add(record)
    try:
        await db.flush()
        await db.refresh(record)
        response = SavedSearchResponse.model_validate(record)
        await db.commit()
    except IntegrityError as error:
        await _rollback_name_conflict(db, error)
        raise
    return response


@router.patch("/saved/{saved_id}", response_model=SavedSearchResponse)
async def update_saved_search(
    saved_id: ResourceId, request: SavedSearchUpdate, db: Database, user: ActiveUser
) -> SavedSearchResponse:
    statement = (
        update(SavedSearch)
        .where(SavedSearch.id == saved_id, SavedSearch.user_id == user.id)
        .values(**request.model_dump(mode="json", exclude_unset=True))
        .returning(SavedSearch)
    )
    try:
        record = await db.scalar(statement)
        if record is None:
            raise HTTPException(status_code=404, detail="Saved search not found")
        response = SavedSearchResponse.model_validate(record)
        await db.commit()
    except IntegrityError as error:
        await _rollback_name_conflict(db, error)
        raise
    except ValidationError as error:
        await db.rollback()
        raise HTTPException(status_code=422, detail="Replace invalid saved search criteria") from error
    return response


@router.delete("/saved/{saved_id}", status_code=204)
async def delete_saved_search(
    saved_id: ResourceId, db: Database, user: ActiveUser
) -> Response:
    statement = (
        delete(SavedSearch)
        .where(SavedSearch.id == saved_id, SavedSearch.user_id == user.id)
        .returning(SavedSearch.id)
    )
    if await db.scalar(statement) is None:
        raise HTTPException(status_code=404, detail="Saved search not found")
    await db.commit()
    return Response(status_code=204)
