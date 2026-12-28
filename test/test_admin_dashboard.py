from datetime import date, datetime, timezone
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import create_engine
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateTable

from api.models.base import Base
from api.models.enums.docs import ClearanceLevel
from api.models.enums.user import AccountStatus
from api.views.admin import admin_dashboard
from core.dependencies import get_db
from core.security import get_current_active_user


PREFIX = "/api/admin/dashboard"
SUBROUTES = (
    "",
    "/activity-trend",
    "/category-distribution",
    "/review-summary",
    "/recent-ingestions",
    "/classification-quality",
    "/office-activity",
    "/insights",
)
MANILA = ZoneInfo("Asia/Manila")
NOW = datetime(2026, 4, 10, 12, tzinfo=MANILA)


class DashboardTestSession:
    """Execute dashboard queries against isolated fixtures, and compile for PostgreSQL."""

    def __init__(self, session: Session) -> None:
        self.session = session

    async def execute(self, query):
        query.compile(dialect=postgresql.dialect())
        return self.session.execute(query)

    async def scalar(self, query):
        return (await self.execute(query)).scalar()


def _sql_timezone(zone: str, value: str) -> str:
    timestamp = datetime.fromisoformat(value)
    target = ZoneInfo(zone)
    if timestamp.tzinfo is None:
        return timestamp.replace(tzinfo=target).astimezone(timezone.utc).isoformat()
    return timestamp.astimezone(target).replace(tzinfo=None).isoformat()


def _sql_date_trunc(unit: str, value: str) -> str:
    assert unit == "month"
    return datetime.fromisoformat(value).replace(day=1).date().isoformat()


def _insert(session: Session, table: str, **values) -> None:
    session.execute(Base.metadata.tables[table].insert().values(**values))


def _seed(session: Session) -> None:
    april = datetime(2026, 4, 2)
    march = datetime(2026, 3, 2)
    _insert(session, "system_role", id=1, name="Admin")
    _insert(session, "system_role", id=2, name="Staff")
    for user_id, office, active in ((1, " Archives ", True), (2, "Records", True), (3, "", False)):
        _insert(
            session, "users", id=user_id, username=f"user{user_id}", password="fixture",
            first_name="Fixture", middle_name="", last_name="User", email=f"{user_id}@example.test",
            birth_date=date(1990, 1, 1), position="Staff", employee_number=str(user_id),
            office=office, division="Fixture", account_status=AccountStatus.ACTIVE,
            is_active=active, is_superuser=False, system_role_id=min(user_id, 2), created_at=march,
        )
    for category_id, name in ((1, "Records"), (2, "Sensitive")):
        _insert(session, "document_category", id=category_id, name=name, created_at=march)
    for doc_id, created_at, clearance, deleted, owner in (
        (1, april, ClearanceLevel.PUBLIC, False, 1),
        (2, march, ClearanceLevel.PUBLIC, False, 1),
        (3, april, ClearanceLevel.SECRET, False, 1),
        (4, april, ClearanceLevel.PUBLIC, True, 1),
        (5, april, ClearanceLevel.INTERNAL, False, 2),
    ):
        _insert(
            session, "documents", id=doc_id, title=f"Document {doc_id}",
            department_order=f"REF-{doc_id}", series_years=date(2026, 1, 1),
            physical_shelf_location="Shelf", document_category_id=2 if doc_id == 3 else 1,
            created_by_id=owner, created_at=created_at, clearance_level=clearance,
            is_deleted=deleted,
        )
    for version_id, doc_id, version, state, current, uploader, uploaded_at in (
        (1, 1, 1, "indexed", False, 1, None),
        (2, 1, 2, "failed: private storage path", True, 2, april),
        (3, 2, 1, "indexed", True, 1, None),
        (4, 3, 1, "indexed", True, 1, april),
        (5, 4, 1, "indexed", True, 1, april),
        (6, 5, 1, "uploaded", True, 2, None),
        (7, 2, 2, "indexed", False, 3, None),
    ):
        _insert(
            session, "document_version", id=version_id, document_id=doc_id,
            version_number=version, storage_path="/private", file_name="document.pdf",
            file_extension="pdf", mime_type="application/pdf", file_size=1,
            checksum=str(version_id), uploaded_by_id=uploader, status=state, is_current=current,
            uploaded_at=uploaded_at, classification_status="needs_review" if version_id == 2 else None,
            needs_text_review=version_id == 2,
        )
    for proposal_id, version_id, status in (
        (1, 2, "pending"), (2, 3, "failed"), (3, 3, "accepted"), (4, 6, "failed"),
    ):
        _insert(
            session, "archive_proposals", id=proposal_id, document_version_id=version_id,
            status=status, created_at=april,
        )
    for classification_id, version_id, source, label, status, timestamp in (
        (1, 2, "ensemble", "memo", None, march),
        (2, 2, "human", "report", "verified", march),
        (3, 2, "human", "memo", "verified", april),
        (4, 3, "ensemble", "memo", None, march),
        (5, 3, "human", "report", "verified", april),
        (6, 6, "human", "memo", "verified", march),
        (7, 6, "ensemble", "memo", None, april),
    ):
        _insert(
            session, "document_classifications", id=classification_id,
            document_version_id=version_id, source=source, label=label, confidence=1.0,
            status=status, created_at=timestamp,
        )
    _insert(session, "conversation", id=1, user_id=2, title="Fixture", created_at=march)
    for message_id, timestamp in (
        (1, march), (2, datetime(2026, 3, 31, 17)), (3, april), (4, datetime(2026, 4, 30)),
    ):
        _insert(
            session, "chat_messages", id=message_id, conversation_id=1, sender_type="user",
            content="Fixture prompt", tokens_used=0, created_at=timestamp,
        )
    for message_id, timestamp in [(n, march) for n in range(10, 15)] + [
        (n, april) for n in range(20, 27)
    ]:
        _insert(
            session, "chat_messages", id=message_id, conversation_id=1, sender_type="assistant",
            content="Fixture reply", tokens_used=0, created_at=timestamp,
        )
        for version_id in (2, 3, 4):
            _insert(
                session, "chat_messages_sources", message_id=message_id,
                document_version_id=version_id, created_at=timestamp, cited_text_snippet="",
            )
    session.commit()


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
def dashboard(monkeypatch):
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        raw = connection.connection.driver_connection
        raw.create_function("timezone", 2, _sql_timezone)
        raw.create_function("date_trunc", 2, _sql_date_trunc)
        for name in (
            "system_role", "users", "document_category", "documents", "document_version",
            "archive_proposals", "document_classifications", "conversation",
            "chat_messages", "chat_messages_sources",
        ):
            connection.execute(CreateTable(Base.metadata.tables[name]))

    with Session(engine) as session:
        _seed(session)
        caller = SimpleNamespace(
            id=1, system_role_id=1, is_superuser=False,
            system_role=SimpleNamespace(role_permissions=[SimpleNamespace(permission_name="documents:read_all")]),
        )

        async def db_override():
            yield DashboardTestSession(session)

        app = FastAPI()
        app.include_router(admin_dashboard.router, prefix="/api")
        app.dependency_overrides[get_db] = db_override
        app.dependency_overrides[get_current_active_user] = lambda: caller
        monkeypatch.setattr(admin_dashboard, "_reporting_now", lambda: NOW)
        yield app, caller, session
    engine.dispose()


@pytest.mark.anyio
async def test_every_dashboard_endpoint_requires_admin(dashboard):
    app, caller, _ = dashboard
    assert set(app.openapi()["paths"]) == {PREFIX + path for path in SUBROUTES}
    caller.system_role_id = 2
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        for route in SUBROUTES:
            assert (await client.get(PREFIX + route)).status_code == 403


@pytest.mark.anyio
async def test_summary_and_trend_use_manila_boundaries(dashboard):
    app, _, _ = dashboard
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        summary = (await client.get(PREFIX)).json()
        assert summary["total_digitalized"] == 1
        assert summary["active_personnel"] == 2
        assert summary["monthly_ai_queries"] == 2
        assert summary["ai_inquiries"] == {"current": 2, "previous": 1, "change_percent": 100.0}
        assert summary["document_records_created"]["current"] == 2
        trend = (await client.get(PREFIX + "/activity-trend?months=3")).json()["buckets"]
        assert trend == [
            {"month_start": "2026-02-01", "document_records_created": 0, "ai_inquiries": 0, "cited_replies": 0},
            {"month_start": "2026-03-01", "document_records_created": 1, "ai_inquiries": 1, "cited_replies": 5},
            {"month_start": "2026-04-01", "document_records_created": 2, "ai_inquiries": 2, "cited_replies": 7},
        ]


@pytest.mark.anyio
async def test_visibility_queue_counts_and_ingestion_status(dashboard):
    app, caller, _ = dashboard
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        categories = (await client.get(PREFIX + "/category-distribution")).json()
        assert categories == [{"category_id": 1, "label": "Records", "count": 3}]
        review = (await client.get(PREFIX + "/review-summary")).json()
        assert review == {
            "pending_archive_review": 1, "failed_archiving": 0, "classification_review": 1,
            "text_review": 1, "total_needing_attention": 1,
        }
        response = await client.get(PREFIX + "/recent-ingestions")
        assert response.status_code == 200, response.text
        assert "private" not in response.text
        by_version = {row["version_id"]: row for row in response.json()}
        assert set(by_version) == {1, 2, 3, 6, 7}
        assert by_version[2]["processing_status"] == "failed"
        assert by_version[2]["archive_review_status"] == "pending"
        assert by_version[2]["uploader_office"] == "Records"
        assert by_version[2]["upload_time_source"] == "version_upload"
        assert by_version[1]["upload_time_source"] == "document_created"
        assert by_version[7]["uploaded_at"] is None
        assert response.json()[-1]["version_id"] == 7
        assert (await client.get(PREFIX + "/recent-ingestions?limit=0")).status_code == 422

        caller.is_superuser = True
        categories = (await client.get(PREFIX + "/category-distribution")).json()
        assert {row["category_id"]: row["count"] for row in categories} == {1: 3, 2: 1}
        review = (await client.get(PREFIX + "/review-summary")).json()
        assert review == {
            "pending_archive_review": 1, "failed_archiving": 0, "classification_review": 1,
            "text_review": 1, "total_needing_attention": 1,
        }

        caller.system_role = SimpleNamespace(
            role_permissions=[SimpleNamespace(permission_name=grant) for grant in ("documents:read_all", "documents:write")],
        )
        review = (await client.get(PREFIX + "/review-summary")).json()
        assert review == {
            "pending_archive_review": 1, "failed_archiving": 1, "classification_review": 1,
            "text_review": 1, "total_needing_attention": 2,
        }
        assert review["total_needing_attention"] == 2


@pytest.mark.anyio
async def test_classification_office_totals_and_insights(dashboard):
    app, _, session = dashboard
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        quality = (await client.get(PREFIX + "/classification-quality")).json()
        assert quality == {
            "reviewed_versions": 3, "compared_versions": 2, "matches": 1,
            "agreement_percent": 50.0,
        }
        assert (await client.get(PREFIX + "/office-activity")).json() == [
            {"office": "Archives", "active_personnel": 1, "uploaded_versions": 2},
            {"office": "Records", "active_personnel": 1, "uploaded_versions": 2},
            {"office": None, "active_personnel": 0, "uploaded_versions": 1},
        ]
        response = await client.get(PREFIX + "/insights")
        assert "Fixture" not in response.text
        assert response.json()["insights"] == [
            {
                "category_id": 1, "category": "Records",
                "cited_replies": {"current": 7, "previous": 5, "change_percent": 40.0},
            }
        ]
        labels = Base.metadata.tables["document_classifications"]
        session.execute(labels.delete().where(labels.c.source == "ensemble"))
        session.execute(Base.metadata.tables["chat_messages_sources"].delete())
        session.commit()
        assert (await client.get(PREFIX + "/classification-quality")).json()["agreement_percent"] is None
        assert (await client.get(PREFIX + "/insights")).json()["insights"] == []
