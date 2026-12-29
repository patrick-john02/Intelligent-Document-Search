from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker

from api.models.document import ArchiveProposal, DocumentAuditLogs, DocumentModel
from sqlalchemy import select
from api.views import archive_review_views
from test.test_search_api import postgres  # noqa: F401


pytestmark = pytest.mark.anyio


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def proposal_api(postgres):  # noqa: F811
    sessions = async_sessionmaker(postgres)
    stored = {
        "document_type": "communication",
        "document_type_confidence": 0.9,
        "duplicates": [
            {"document_id": 1, "title": "Stale public title", "similarity": 0.8, "match_type": "EXACT_HASH"},
            {"document_id": 3, "title": "Restricted synthetic reference", "similarity": 0.99, "match_type": "EXACT_HASH"},
            {"document_id": 5, "title": "Above ceiling", "similarity": 0.92, "match_type": "EXACT_HASH"},
        ],
        "summary": "Restricted synthetic reference",
        "title": "Restricted synthetic reference",
        "series_year": 1999,
        "department_order": "Restricted order",
        "suggested_shelf_location": "Restricted shelf",
    }
    async with sessions() as db:
        proposal = ArchiveProposal(
            document_version_id=21, model_name="fixture-llm", proposal=stored,
            error_message="Private synthetic diagnostic", created_at=datetime(2026, 1, 1),
        )
        db.add(proposal)
        await db.flush()
        proposal_id = proposal.id
        await db.commit()

    app = FastAPI()
    app.include_router(archive_review_views.router, prefix="/api")
    user = SimpleNamespace(id=1, is_superuser=False, system_role=None)

    async def get_db():
        async with sessions() as db:
            yield db

    app.dependency_overrides[archive_review_views.get_db] = get_db
    app.dependency_overrides[archive_review_views.get_current_active_user] = lambda: user
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test/api/archive/") as client:
        yield client, user, proposal_id, stored, sessions


@pytest.mark.security_db
@pytest.mark.parametrize("grant,expected_ids", [(None, []), ("documents:read_public", [1])])
async def test_proposal_read_routes_project_only_authorized_data(proposal_api, grant, expected_ids):
    client, user, proposal_id, stored, sessions = proposal_api
    if grant:
        user.system_role = SimpleNamespace(role_permissions=[SimpleNamespace(permission_name=grant)])
    responses = []
    for path in ("queue", "version/21/latest", str(proposal_id)):
        response = await client.get(path)
        assert response.status_code == 200
        row = response.json()
        if path == "queue":
            row, = row
        responses.append(row)
        assert row["proposal"].get("summary") is None
        assert [item["document_id"] for item in row["proposal"]["duplicates"]] == expected_ids
        if expected_ids:
            assert row["proposal"]["duplicates"][0]["title"] == "Archive"
        assert "Restricted synthetic reference" not in response.text
        assert "Private synthetic diagnostic" not in response.text
        assert row["error_message"] == "The archiving run failed."
        assert row["needs_human_review"]

    assert responses[0] == responses[1] == responses[2]
    async with sessions() as db:
        assert (await db.get(ArchiveProposal, proposal_id)).proposal == stored

@pytest.mark.security_db
async def test_accept_uses_sanitized_values_and_preserves_proposal(proposal_api, monkeypatch):
    client, _, proposal_id, stored, sessions = proposal_api
    confirm = AsyncMock()
    monkeypatch.setattr(archive_review_views, "confirm_classification", confirm)
    monkeypatch.setattr(archive_review_views, "reindex_from_checkpoint", Mock())
    response = await client.post(f"{proposal_id}/accept", json={})
    assert response.status_code == 200, response.text
    assert response.json()["final_values"] == {
        "title": "Archive", "document_type": "communication", "series_year": 2023,
        "department_order": "REF-2", "physical_shelf_location": "Cabinet A \u2022 Shelf 2",
    }
    confirm.assert_awaited_once_with(21, "communication", 1)
    async with sessions() as db:
        document = await db.get(DocumentModel, 2)
        assert document.title == "Archive"
        assert document.department_order == "REF-2"
        assert document.series_years.year == 2023
        assert (await db.get(ArchiveProposal, proposal_id)).proposal == stored
        event = (await db.scalars(select(DocumentAuditLogs))).one()
        assert (event.actions, event.document_id, event.document_version_id) == ("archive_accept", 2, 21)
        assert event.details == {"proposal_id": proposal_id}


@pytest.mark.parametrize("model", ["ml-fast-path", "fixture-llm"])
def test_proposal_projection_keeps_only_approved_fields(model):
    raw = {
        "title": "Primary title",
        "document_type": "communication",
        "document_type_confidence": 2,
        "suggested_shelf_location": "Restricted shelf",
        "issues": [
            "No extracted text found for this document.",
            "Possible duplicate(s) detected (5 match(es)).",
            "Restricted text",
        ],
        "duplicates": [
            {"document_id": True, "match_type": "EXACT_HASH", "similarity": 1},
            {"document_id": 1, "title": "Old title", "match_type": "EXACT_HASH", "similarity": 1},
            {"document_id": 2, "title": "Restricted", "match_type": "EXACT_HASH", "similarity": 1},
        ],
        "unrecognized": "Restricted value",
    }
    row = ArchiveProposal(proposal=raw, model_name=model, needs_human_review=False)
    result, review = archive_review_views._sanitize_proposal(row, {1: "Current title"})
    assert review
    assert result["title"] == ("Primary title" if model == "ml-fast-path" else None)
    assert result["document_type_confidence"] == 1
    assert result["suggested_shelf_location"] is None
    assert result["duplicates"] == [{
        "document_id": 1, "title": "Current title", "match_type": "EXACT_HASH", "similarity": 1.0,
    }]
    assert result["issues"] == [
        "No extracted text found for this document.",
        "Possible duplicate(s) detected (1 match(es)).",
    ]
    assert "unrecognized" not in result
    assert row.proposal["duplicates"][1]["title"] == "Old title"


def test_malformed_proposal_fails_closed():
    row = ArchiveProposal(proposal=["unexpected"], needs_human_review=False)
    assert archive_review_views._sanitize_proposal(row, {}) == (None, True)
