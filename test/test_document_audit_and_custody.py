import asyncio
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker

from api.models.document import ArchiveProposal, DocumentAuditLogs
from api.views import archive_review_views, document_views, locator
from api.views.admin import admin_audit
from core.dependencies import get_db
from core.security import get_current_active_user
from test.test_document_views import make_user
from test.test_search_api import postgres  # noqa: F401

pytestmark = [pytest.mark.anyio, pytest.mark.security_db]


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def audit_api(postgres):  # noqa: F811
    sessions = async_sessionmaker(postgres, expire_on_commit=False)
    user = make_user("documents:read_all", "documents:write")
    user.system_role_id = 1
    app = FastAPI()
    for router in (admin_audit.router, archive_review_views.router, document_views.router, locator.router):
        app.include_router(router, prefix="/api")

    async def session_scope():
        async with sessions() as session:
            yield session

    app.dependency_overrides[get_db] = session_scope
    app.dependency_overrides[get_current_active_user] = lambda: user
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test/api/") as client:
        yield client, user, sessions


async def test_audit_scope_applies_to_list_export_and_ingestions(audit_api):
    client, user, sessions = audit_api
    timestamp = datetime(2026, 11, 2, tzinfo=timezone.utc)
    async with sessions() as db:
        db.add_all([
            DocumentAuditLogs(
                actions="view", user_id=2, document_id=document_id, clearance_level=level,
                created_at=timestamp, access_granted=True,
            )
            for document_id, level in ((1, "public"), (4, "confidential"), (2, "secret"))
        ])
        db.add(DocumentAuditLogs(
            actions="search", user_id=2, query_text="private search", created_at=timestamp,
            access_granted=True,
        ))
        await db.commit()

    path = "admin/audit/logs"
    user.system_role_id = 2
    assert (await client.get(path)).status_code == 403
    assert (await client.get(f"{path}/export")).status_code == 403
    user.system_role_id = 3
    listing = (await client.get(path, params={"page_size": 1, "action": "view"})).json()
    assert listing["total"] == 1
    visible, = listing["items"]
    assert visible["document_id"] == 1
    assert visible["actor"]["id"] == 2
    assert (await client.get(path, params={"document_id": 4})).json()["total"] == 0
    search, = (await client.get(path, params={"action": "search"})).json()["items"]
    assert search["query_text"] is None
    assert (await client.get(path, params={"search": "private search"})).json()["total"] == 0

    export = await client.get(f"{path}/export", params={"format": "json", "action": "view"})
    assert export.status_code == 200, export.text
    assert export.json() == [visible]
    csv_export = await client.get(f"{path}/export", params={"action": "view"})
    assert csv_export.headers["content-disposition"].endswith('"document-audit.csv"')
    assert len(csv_export.text.splitlines()) == 2
    assert (await client.get(path, params={"action": "audit_export"})).json()["total"] == 2

    ingestions = await client.get("admin/audit/ingestions", params={"processing_status": "processing"})
    assert ingestions.status_code == 200, ingestions.text
    assert [row["document_id"] for row in ingestions.json()["items"]] == [7]


async def test_review_notes_and_pagination_respect_admin_and_document_scope(audit_api):
    client, user, sessions = audit_api
    async with sessions() as db:
        for version, level in ((11, "public"), (21, "internal"), (41, "confidential")):
            db.add(ArchiveProposal(
                document_version_id=version, status="rejected", reviewed_by_id=2,
                review_note=f"Note for {level}", reviewed_at=datetime(2026, 11, 2, 9),
                created_at=datetime(2026, 11, 2, 8),
            ))
        await db.commit()

    params = {"status": "rejected", "page_size": 1}
    result = await client.get("archive/decisions", params=params)
    assert result.status_code == 200, result.text
    assert result.json()["total"] == 2
    row, = result.json()["items"]
    assert row["review_note"] == "Note for internal"
    assert row["reviewed_by"]["username"] == "user2"
    assert row["reviewed_at"].endswith("+08:00")
    user.system_role_id = 2
    assert (await client.get("archive/decisions", params=params)).status_code == 403
    private_note = await client.get(f"archive/{row['id']}")
    assert private_note.status_code == 200, private_note.text
    assert private_note.json()["review_note"] is None
    user.id = 2
    own_note = await client.get(f"archive/{row['id']}")
    assert own_note.json()["review_note"] == "Note for internal"


async def test_custody_and_vault_preserve_scope_and_history(audit_api):
    client, user, _ = audit_api
    prefix = "locator/documents"
    assert (await client.post(f"{prefix}/4/checkout", json={"holder_name": "Pat"})).status_code == 404
    user.system_role = SimpleNamespace(
        role_permissions=[SimpleNamespace(permission_name="documents:read_all")],
    )
    assert (await client.post(f"{prefix}/1/checkout", json={"holder_name": "Pat"})).status_code == 403

    for document_id in (2, 7):
        barcode = await client.patch(f"documents/{document_id}/update", json={"physical_barcode": "  TEST-01  "})
        assert barcode.status_code == (200 if document_id == 2 else 409), barcode.text
    target = f"{prefix}/2"
    payload = {"holder_name": "Pat", "holder_office": "Records"}
    responses = await asyncio.gather(
        client.post(f"{target}/checkout", json=payload),
        client.post(f"{target}/checkout", json=payload),
    )
    assert sorted(response.status_code for response in responses) == [201, 409]
    listing = await client.get(prefix, params={"barcode": "TEST-01"})
    row, = listing.json()
    assert (row["id"], row["custody_status"], row["custody_holder"]) == (2, "checked_out", "Pat")
    assert (await client.delete("documents/2/delete")).status_code == 409

    returned = await client.post(f"{target}/return")
    assert returned.status_code == 200, returned.text
    assert returned.json()["returned_by_id"] == 1
    assert (await client.post(f"{target}/return")).status_code == 409
    history = (await client.get(f"{target}/custody-history")).json()
    assert history == [returned.json()]
    assert (await client.delete("documents/2/delete")).status_code == 200
    vault = (await client.get("documents/deleted-records")).json()
    deleted = next(document for document in vault if document["id"] == 2)
    assert deleted["deleted_at"].endswith("Z")
    assert deleted["deleted_by"]["id"] == 1
    assert (await client.get(f"{target}/custody-history")).status_code == 404
    assert (await client.post("documents/2/deleted-records")).status_code == 200
    document = (await client.get("documents/2")).json()
    assert document["deleted_at"] is None and document["deleted_by"] is None
    assert (await client.get(f"{target}/custody-history")).json() == history
