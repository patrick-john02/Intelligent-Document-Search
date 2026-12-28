from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.dialects import postgresql

from api.schema.search_schema import (
    FacetRequest,
    HighlightSpan,
    MatchesRequest,
    Passage,
    SavedSearchCreate,
    SavedSearchUpdate,
    SearchCriteriaRead,
    SearchRequest,
    SearchResult,
)
from api.views import search, search_views
from tools.access.permissions import READ_ALL_DOCUMENTS, READ_PUBLIC_DOCUMENTS, has_permission


@pytest.mark.parametrize("query", ["a", '"a"', '""'])
@pytest.mark.parametrize("schema", [FacetRequest, SearchRequest, MatchesRequest])
def test_short_queries_are_invalid(schema, query):
    kwargs = {"version_id": 1} if schema is MatchesRequest else {}
    with pytest.raises(ValidationError, match="at least 2"):
        schema(query=query, **kwargs)


@pytest.mark.parametrize("query", ["", " ", "ab", '"ab"'])
def test_search_accepts_browse_and_longer_queries(query):
    assert SearchRequest(query=query).query == query.strip()


@pytest.mark.parametrize("payload", [
    {"filters": {"from_date": "2024-05-01", "to_date": "2024-04-30"}},
    {"filters": {"unknown": 1}},
    {"unknown": 1},
    {"schema_version": 2},
    {"page_size": 51},
    {"offset": 10_001},
])
def test_strict_writes(payload):
    with pytest.raises(ValidationError):
        SearchRequest.model_validate(payload)


@pytest.mark.parametrize("payload", [{}, {"name": None}, {"criteria": None}])
def test_saved_search_patch_requires_changes(payload):
    with pytest.raises(ValidationError):
        SavedSearchUpdate.model_validate(payload)


def test_saved_criteria_can_read_old_short_queries_and_ignore_extra_keys():
    old_criteria = {"query": "x", "unknown": 1, "filters": {"unknown": 2, "category_id": 4}}
    criteria = SearchCriteriaRead.model_validate(old_criteria)
    assert criteria.query == "x"
    assert criteria.schema_version == 1
    assert criteria.filters.category_id == 4
    assert "unknown" not in criteria.model_dump()
    assert "unknown" not in criteria.filters.model_dump()
    with pytest.raises(ValidationError):
        SavedSearchCreate(name="old", criteria=old_criteria)


@pytest.mark.parametrize(("grant", "permission"), [
    ("documents:read_all", READ_ALL_DOCUMENTS),
    ("documents.read_all", READ_ALL_DOCUMENTS),
    ("document:read_all", READ_ALL_DOCUMENTS),
    ("document.read_all", READ_ALL_DOCUMENTS),
    ("documents:read_public", READ_PUBLIC_DOCUMENTS),
    ("document:read_public", READ_PUBLIC_DOCUMENTS),
    ("documents.read_public", READ_PUBLIC_DOCUMENTS),
])
def test_permission_aliases(grant, permission):
    assert has_permission({grant}, permission)
    assert not has_permission(set(), permission)


def test_wildcard_denies_record_read_grants():
    assert not has_permission({"*"}, READ_ALL_DOCUMENTS)
    assert not has_permission({"*"}, READ_PUBLIC_DOCUMENTS)

    assert not has_permission({"document:write"}, permission)


@pytest.mark.parametrize(("raw", "excerpt", "expected_spans"), [
    ("\x02Penalties\x03 apply.", "Penalties apply.", [(0, 9)]),
    (
        " | WHAT: | [?📄  \x02Provincial\x03?] | [?meeting]  | ",
        "WHAT: 📄 Provincial · meeting",
        [(9, 19)],
    ),
    ("[[Text]] \x03and \x02malformed", "[[Text]] and malformed", []),
    ("\x02broken \x02valid\x03\x03", "broken valid", [(7, 12)]),
    ("\x02 |  match \x03 | ", "match", [(0, 5)]),
    ("No matches", "No matches", []),
    ("", "", []),
])
def test_parse_highlighted_excerpt(raw, excerpt, expected_spans):
    cleaned, spans = search._parse_highlighted_excerpt(raw)
    assert cleaned == excerpt
    assert [(span.start, span.end) for span in spans] == expected_spans
    previous_end = 0
    for span in spans:
        assert previous_end <= span.start < span.end <= len(cleaned.encode("utf-16-le")) // 2
        previous_end = span.end


@pytest.mark.parametrize(("start", "end"), [(-1, 2), (0, 0), (3, 2), (2, 2)])
def test_highlight_span_requires_a_nonempty_range(start, end):
    with pytest.raises(ValidationError):
        HighlightSpan(start=start, end=end)


def test_excerpt_and_ocr_fields_have_compatible_defaults():
    assert Passage(chunk_id=1, excerpt="Plain text").highlights == []
    result = SearchResult.model_construct()
    assert result.is_scanned is False
    assert result.ocr_score is None


@pytest.mark.parametrize(("column", "metadata", "expected"), [
    (9, "3", 9),
    (None, "003", 3),
    (None, None, None),
    (None, "N/A", None),
    (None, "²", None),
    (None, "0", None),
    (None, "-1", None),
    (None, "2147483648", None),
    (None, "9" * 5000, None),
])
def test_passage_page_number_handles_dirty_metadata(column, metadata, expected):
    assert search._passage_page_number(column, metadata) == expected


@pytest.mark.anyio
async def test_search_statements_compile_for_postgres():
    class CompileSession:
        statements = []

        def __iter__(self):
            return iter(())

        async def execute(self, statement):
            self.statements.append(str(statement.compile(dialect=postgresql.dialect())))
            return self

        def mappings(self):
            return []

    request = SearchRequest(query="filing penalty", filters={"category_id": 1})
    user = SimpleNamespace(id=1, is_superuser=True, system_role=None)
    eligible = search._eligible_documents(user, request.filters)
    ranked = search._ranked_documents(request, eligible)
    conditions = search._facet_conditions(ranked, request.filters)
    db = CompileSession()
    await db.execute(select(ranked).where(*conditions.values()))
    await search._facets(db, request, user)
    await search._passages(db, eligible, request.query, [1], offset=0, limit=3)
    await search._tags(db, [1])
    await search._extractions(db, [])
    await search._extractions(db, [1, 2])
    assert ["DISTINCT ON" in statement for statement in db.statements] == [
        True, True, True, False, False,
    ]
    assert "UNION ALL" in db.statements[1]
    assert "ts_headline" in db.statements[2]
    assert "page_number" in db.statements[2]
    assert "meta_page_number" in db.statements[2]
    assert "translate" in db.statements[2]
    assert "document_extractions.document_version_id IN" in db.statements[4]


@pytest.fixture
def anyio_backend():
    return "asyncio"


def test_legacy_endpoint_is_deprecated():
    app = FastAPI()
    app.include_router(search_views.router, prefix="/api")
    assert app.openapi()["paths"]["/api/documents/search"]["get"]["deprecated"] is True


@pytest.mark.anyio
async def test_search_requires_authentication():
    app = FastAPI()
    app.include_router(search.router, prefix="/api")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/api/search/documents", json={})
    assert response.status_code == 401
