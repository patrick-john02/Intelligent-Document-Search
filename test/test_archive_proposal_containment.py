from datetime import datetime
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker

from api.models.document import ArchiveProposal
from api.views import archive_review_views
from test.test_search_api import postgres  # noqa: F401


pytestmark = [pytest.mark.anyio, pytest.mark.security_db]


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def proposal_api(postgres):  # noqa: F811
    sessions = async_sessionmaker(postgres)
    stored = {
        "document_type": "Order",
        "document_type_confidence": 0.9,
        "duplicates": [
            {"document_id": 1, "title": "Stale public title", "similarity": 0.8, "match_type": "exact"},
            {"document_id": 3, "title": "Restricted synthetic reference", "similarity": 0.99, "match_type": "exact"},
            {"document_id": 5, "title": "Above ceiling", "similarity": 0.92, "match_type": "exact"},
        ],
        "summary": "Restricted synthetic reference",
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
