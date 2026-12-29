import asyncio
from datetime import date
from unittest.mock import Mock

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker

from api.models.document import DocumentAuditLogs, DocumentModel
from api.schema.office_settings_schema import fiscal_year_for
from api.views import category_views, document_views
from api.views.admin import office_settings
from core.dependencies import get_db
from core.file_storage import ALLOWED_EXTENSIONS
from core.security import get_current_active_user
from test.test_document_views import make_user
from test.test_search_api import postgres  # noqa: F401

pytestmark = [pytest.mark.anyio, pytest.mark.security_db]


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def settings_api(postgres):  # noqa: F811
    sessions = async_sessionmaker(postgres, expire_on_commit=False)
    user = make_user()
    user.system_role_id = 2
    app = FastAPI()
    for router in (
        office_settings.router, office_settings.branding_router, category_views.router, document_views.router,
    ):
        app.include_router(router, prefix="/api")

    async def session_scope():
        async with sessions() as session:
            yield session

    app.dependency_overrides[get_db] = session_scope
    app.dependency_overrides[get_current_active_user] = lambda: user
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test/api/") as client:
        yield client, user, sessions


async def test_settings_admin_boundary_and_runtime_allowlist(settings_api, monkeypatch):
    client, user, _ = settings_api
    assert (await client.get("admin/settings")).status_code == 403
    assert (await client.get("admin/settings/runtime")).status_code == 403
    assert (await client.patch("admin/settings", json={"organization_name": "Records"})).status_code == 403

    # Use synthetic values to prove the endpoint never serializes the underlying settings object.
    forbidden = {
        "GROQ": "synthetic-groq-token",
        "GOOGLE_API_KEY": "synthetic-google-key",
        "CLOUDFLARE_API_TOKEN": "synthetic-cloudflare-token",
        "POSTGRES_PASSWORD": "synthetic-db-password",
        "DATABASE_URL": "postgresql://synthetic.example/database",
        "REDIS_URL": "redis://synthetic.example/0",
        "DOCUMENT_PATH": "C:/synthetic/private-storage",
        "MCP_PRIVATE_KEY_FILE": "C:/synthetic/private-signing-key.pem",
    }
    for key, value in forbidden.items():
        monkeypatch.setattr(office_settings.app_settings, key, value)
    user.system_role_id = 3
    response = await client.get("admin/settings/runtime")
    assert response.status_code == 200, response.text
    payload = response.json()
    assert set(payload) == {
        "max_upload_bytes", "allowed_upload_extensions", "reporting_timezone", "clearance_levels", "session",
        "ai_pipeline",
    }
    assert payload["allowed_upload_extensions"] == sorted(ALLOWED_EXTENSIONS)
    assert payload["session"] == {
        "access_token_expires_minutes": office_settings.access_token_expires_min,
        "idle_timeout_minutes": office_settings.idle_timeout_min,
    }
    assert payload["clearance_levels"] == ["public", "internal", "confidential", "secret", "top_secret"]
    assert all(value not in response.text for value in forbidden.values())

    monkeypatch.setattr(office_settings, "embedding_model", office_settings.CloudflareWorkersAIEmbeddings(
        account_id="synthetic-account", api_token="synthetic-embedding-token", model="@cf/test/embedding",
    ))
    monkeypatch.setattr(office_settings, "reranker", office_settings.CloudflareReranker(
        account_id="synthetic-account", api_token="synthetic-reranker-token", model="@cf/test/reranker", enabled=False,
    ))
    cloudflare = await client.get("admin/settings/runtime")
    assert cloudflare.status_code == 200, cloudflare.text
    pipeline = cloudflare.json()["ai_pipeline"]
    assert (pipeline["embedding_provider"], pipeline["embedding_model"]) == ("cloudflare", "@cf/test/embedding")
    assert (pipeline["reranker_provider"], pipeline["reranker_model"], pipeline["reranker_enabled"]) == (
        "cloudflare", "@cf/test/reranker", False,
    )
    assert "synthetic-account" not in cloudflare.text
    assert "synthetic-embedding-token" not in cloudflare.text
    assert "synthetic-reranker-token" not in cloudflare.text


async def test_settings_persist_and_enforce_default_intake_clearance(settings_api, tmp_path, monkeypatch):
    client, user, sessions = settings_api
    user.system_role_id = 1
    initial, parallel = await asyncio.gather(client.get("admin/settings"), client.get("admin/settings"))
    assert initial.status_code == 200, initial.text
    assert parallel.status_code == 200, parallel.text
    assert initial.json() == parallel.json()
    assert initial.json()["default_intake_clearance"] == "public"
    assert initial.json()["updated_at"] is None

    for invalid in (
        {"organization_name": None}, {"system_brand_title": "   "}, {"fiscal_year_start_month": 13},
        {"idle_timeout_minutes": 60}, {"default_intake_clearance": "restricted"},
    ):
        assert (await client.patch("admin/settings", json=invalid)).status_code == 422

    patches = await asyncio.gather(
        client.patch("admin/settings", json={"organization_name": "  Records Office  ", "department_code": "DOC"}),
        client.patch("admin/settings", json={
            "default_intake_clearance": "confidential", "date_format": "DD/MM/YYYY", "fiscal_year_start_month": 7,
        }),
    )
    assert [response.status_code for response in patches] == [200, 200]
    current = (await client.get("admin/settings")).json()
    assert current["organization_name"] == "Records Office"
    assert current["department_code"] == "DOC"
    assert current["default_intake_clearance"] == "confidential"
    assert current["updated_by_id"] == 1
    assert current["fiscal_year"]["start_date"][5:] == "07-01"
    assert current["fiscal_year"]["start_label"].startswith("01/07/")
    assert fiscal_year_for(date(2026, 6, 30), 7, "DD/MM/YYYY").start_date == date(2025, 7, 1)
    assert (await client.patch("admin/settings", json={"department_code": "DOC"})).json() == current

    user.system_role_id = 2
    branding = (await client.get("settings/branding")).json()
    assert branding == {
        "organization_name": "Records Office", "system_brand_title": "Intelligent Document Search",
        "date_format": "DD/MM/YYYY",
    }
    monkeypatch.setattr(document_views, "STORAGE_DIRECTORY", tmp_path)
    dispatch = Mock()
    monkeypatch.setattr(document_views, "start_ingestion_pipeline", dispatch)

    async def upload(**clearance):
        return await client.post("documents/upload", files={"file": ("record.pdf", b"synthetic")}, data={
            "title": "Test record", "department_order": "REF", "series_years": "2024-01-01",
            "physical_shelf_locations": "Cabinet A", "document_category_id": 1, **clearance,
        })

    assert (await upload()).status_code == 403
    dispatch.assert_not_called()
    explicit = await upload(clearance_level="public")
    assert explicit.status_code == 201, explicit.text
    user.clearance_level = "confidential"
    implicit = await upload()
    assert implicit.status_code == 201, implicit.text

    async with sessions() as db:
        for response, level in ((explicit, "public"), (implicit, "confidential")):
            record = await db.get(DocumentModel, response.json()["id"])
            assert record.clearance_level == level
        events = (await db.scalars(select(DocumentAuditLogs).where(
            DocumentAuditLogs.actions == "office_settings_update",
        ))).all()
        assert len(events) == 2
        assert all(event.user_id == 1 and event.document_id is None and event.access_granted for event in events)
        clearance_event = next(event for event in events if "default_intake_clearance" in event.details["after"])
        assert clearance_event.details["before"]["default_intake_clearance"] == "public"
        assert clearance_event.details["after"]["default_intake_clearance"] == "confidential"


async def test_category_normalization_conflicts_and_audit(settings_api):
    client, user, sessions = settings_api
    user.system_role = make_user("categories:write").system_role
    for invalid in (" \t ", "x" * 256):
        assert (await client.post("categories/create", data={"name": invalid})).status_code == 422
        assert (await client.patch("categories/1/update", data={"name": invalid})).status_code == 422

    results = await asyncio.gather(
        client.post("categories/create", data={"name": "  Legal  "}),
        client.post("categories/create", data={"name": "legal"}),
    )
    assert sorted(response.status_code for response in results) == [201, 409]
    category = next(response.json() for response in results if response.status_code == 201)
    assert category["name"] in ("Legal", "legal")
    category_id = category["id"]
    assert (await client.patch(f"categories/{category_id}/update", data={"name": " category 1 "})).status_code == 409
    assert (await client.patch(f"categories/{category_id}/update", data={"name": "  LEGAL  "})).json()["name"] == "LEGAL"
    assert (await client.patch("categories/1/delete")).status_code == 409
    assert (await client.patch(f"categories/{category_id}/delete")).status_code == 204

    user.system_role = make_user().system_role
    for method, path, action in (
        ("POST", "categories/create", "category_create"),
        ("PATCH", "categories/1/update", "category_update"),
        ("PATCH", "categories/1/delete", "category_delete"),
    ):
        assert (await client.request(method, path, data={"name": "Denied"})).status_code == 403
        async with sessions() as db:
            allowed, denied = (await db.scalars(
                select(DocumentAuditLogs).where(DocumentAuditLogs.actions == action).order_by(DocumentAuditLogs.id),
            )).all()
            assert allowed.access_granted and allowed.details["category_id"] == category_id
            assert not denied.access_granted and denied.details is None
