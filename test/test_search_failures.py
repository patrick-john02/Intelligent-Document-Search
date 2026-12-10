"""Offline tests: search must tell "search is broken" apart from "nothing found".

The database, vector store and reranker are replaced with fakes, so no Postgres/Ollama/Cloudflare is needed.
"""
import asyncio
from types import SimpleNamespace

import pytest

import tools.documents.search as search_mod
import tools.researcher.search as researcher_mod
from tools.documents.search import SEARCH_UNAVAILABLE_MESSAGE, SearchUnavailableError


def dense_hit(version_id: int, chunk_id: str, text: str):
    doc = SimpleNamespace(page_content=text, metadata={
        "document_id": version_id + 100, "document_version_id": version_id, "chunk_id": chunk_id,
        "file_name": f"doc{version_id}.pdf",
    })
    return doc, 0.2   # (document, distance) like PGVector returns


def lexical_hit(version_id: int, chunk_id: str, text: str):
    return {"content": text, "document_id": version_id + 100, "document_version_id": version_id,
            "chunk_id": chunk_id, "file_name": f"doc{version_id}.pdf", "lexical_score": 0.5}


@pytest.fixture
def fake_search(monkeypatch):
    """Install fakes. Each test chooses whether the dense / lexical half works or fails."""
    def _install(dense="ok", lexical="ok"):
        async def resolve(*args, **kwargs):
            return [1, 2]                                   # pretend 2 authorized versions

        async def similarity(**kwargs):
            if dense == "fail":
                raise ConnectionError("Failed to connect to Ollama")
            return [] if dense == "empty" else [dense_hit(1, "a", "staggered workweek advisory")]

        async def lexical_search(**kwargs):
            if lexical == "fail":
                raise RuntimeError('column "fts_rank" does not exist')
            return [] if lexical == "empty" else [lexical_hit(2, "b", "memo on office hours")]

        async def rerank(query, candidates, top_k=5):
            return candidates[:top_k]                       # keep fused order

        monkeypatch.setattr(search_mod, "resolve_authorized_version_ids", resolve)
        monkeypatch.setattr(search_mod, "search_lexical_chunks", lexical_search)
        monkeypatch.setattr(search_mod, "deps", SimpleNamespace(vector_store=SimpleNamespace(
            asimilarity_search_with_score=similarity)))
        monkeypatch.setattr(search_mod, "reranker", SimpleNamespace(rerank=rerank))
    return _install


def run(coro):
    return asyncio.run(coro)


# ---------- search_documents ----------

def test_both_halves_working_merges_results(fake_search):
    fake_search()
    results = run(search_mod.search_documents("staggered workweek", top_k=5))
    assert {r["document_version_id"] for r in results} == {1, 2}


def test_both_halves_failing_raises_search_unavailable(fake_search):
    fake_search(dense="fail", lexical="fail")
    with pytest.raises(SearchUnavailableError):
        run(search_mod.search_documents("staggered workweek"))


def test_dense_failing_still_returns_keyword_results(fake_search):
    fake_search(dense="fail")
    results = run(search_mod.search_documents("staggered workweek"))
    assert [r["document_version_id"] for r in results] == [2]


def test_keyword_failing_still_returns_vector_results(fake_search):
    fake_search(lexical="fail")
    results = run(search_mod.search_documents("staggered workweek"))
    assert [r["document_version_id"] for r in results] == [1]


def test_both_working_but_nothing_matches_is_a_real_not_found(fake_search):
    fake_search(dense="empty", lexical="empty")
    assert run(search_mod.search_documents("recipe for adobo")) == []


def test_one_half_failing_and_other_empty_is_not_an_error(fake_search):
    # degraded but working: a genuine "not found" from the half that did run
    fake_search(dense="fail", lexical="empty")
    assert run(search_mod.search_documents("recipe for adobo")) == []


# ---------- agent tools: the text the Researcher actually reads ----------

def test_search_tool_says_unavailable_not_not_found(fake_search):
    fake_search(dense="fail", lexical="fail")
    text = run(search_mod.search_document_tool.ainvoke({"query": "staggered workweek"}))
    assert text == SEARCH_UNAVAILABLE_MESSAGE
    assert "No relevant documents found" not in text


def test_search_tool_still_reports_real_not_found(fake_search):
    fake_search(dense="empty", lexical="empty")
    text = run(search_mod.search_document_tool.ainvoke({"query": "recipe for adobo"}))
    assert text.startswith("No relevant documents found")


def test_find_documents_tool_says_unavailable(monkeypatch):
    async def broken(**kwargs):
        raise SearchUnavailableError("both failed")
    monkeypatch.setattr(researcher_mod, "hybrid_search", broken)
    text = run(researcher_mod.find_documents_tool.ainvoke({"query": "staggered workweek"}))
    assert text == SEARCH_UNAVAILABLE_MESSAGE
