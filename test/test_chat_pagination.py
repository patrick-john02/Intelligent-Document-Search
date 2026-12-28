import json
from collections.abc import AsyncIterator
from contextlib import nullcontext
from datetime import date, datetime

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from api.models.conversations import ChatMessages, ChatMessageSources, Conversation
from api.models.document import DocumentModel, DocumentVersion
from api.models.enums.docs import ClearanceLevel
from api.models.users import Users
from core.dependencies import get_db
from core.security import get_current_active_user


class ChatTestSession:
    def __init__(self, session: Session) -> None:
        self.session = session

    async def execute(self, query):
        return self.session.execute(query)

    async def scalar(self, query):
        return self.session.scalar(query)

    async def scalars(self, query):
        return self.session.scalars(query)

    def add(self, instance) -> None:
        self.session.add(instance)

    async def flush(self) -> None:
        self.session.flush()

    async def commit(self) -> None:
        self.session.commit()

    async def refresh(self, instance) -> None:
        self.session.refresh(instance)


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
async def chat_client(monkeypatch) -> AsyncIterator[tuple[AsyncClient, Session]]:
    from api.views.chat_view import router
    from core.configurations import app_settings

    monkeypatch.setattr(app_settings, "CHAT_LEGACY_MAX_CONVERSATION_ID", 0)

    engine = create_engine("sqlite://")
    created_at = datetime(2026, 1, 1)
    try:
        Conversation.__table__.create(engine)
        ChatMessages.__table__.create(engine)
        DocumentModel.__table__.create(engine)
        DocumentVersion.__table__.create(engine)
        ChatMessageSources.__table__.create(engine)
        with Session(engine) as session:
            session.execute(
                Conversation.__table__.insert(),
                [
                    {"id": 1, "user_id": 1, "created_at": created_at},
                    {"id": 2, "user_id": 2, "created_at": created_at},
                    {"id": 3, "user_id": 1, "created_at": created_at},
                ],
            )
            session.execute(
                ChatMessages.__table__.insert(),
                [
                    {
                        "id": message_id,
                        "conversation_id": 1 if message_id % 2 == 0 else 2,
                        "sender_type": "assistant",
                        "content": f"Message {message_id}",
                        "tokens_used": 0,
                        "created_at": created_at,
                    }
                    for message_id in range(1, 151)
                ],
            )
            session.commit()

            app = FastAPI()
            app.include_router(router, prefix="/api")

            async def override_db() -> ChatTestSession:
                return ChatTestSession(session)

            app.dependency_overrides[get_db] = override_db
            app.dependency_overrides[get_current_active_user] = lambda: Users(id=1)
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
                yield client, session
    finally:
        engine.dispose()


@pytest.mark.anyio
async def test_history_traversal_with_new_message(chat_client):
    client, session = chat_client
    response = await client.get("/api/chat/1/messages")
    assert response.status_code == 200
    page = response.json()
    pages = [[item["id"] for item in page["items"]]]
    assert pages[0] == list(range(92, 151, 2))
    assert page["has_more"] is True
    assert page["next_cursor"] == 92

    session.execute(
        ChatMessages.__table__.insert().values(
            id=152,
            conversation_id=1,
            sender_type="user",
            content="New message",
            tokens_used=0,
            created_at=datetime(2026, 1, 2),
        )
    )
    session.commit()

    for cursor in (92, 32):
        response = await client.get("/api/chat/1/messages", params={"before_id": cursor})
        assert response.status_code == 200
        page = response.json()
        pages.append([item["id"] for item in page["items"]])

    assert [item for group in reversed(pages) for item in group] == list(range(2, 151, 2))
    assert page["has_more"] is False
    assert page["next_cursor"] is None


@pytest.mark.anyio
async def test_exact_page_with_cursor_from_another_conversation(chat_client):
    client, _ = chat_client
    response = await client.get("/api/chat/1/messages", params={"before_id": 61})
    assert response.status_code == 200
    page = response.json()
    assert [item["id"] for item in page["items"]] == list(range(2, 61, 2))
    assert page["has_more"] is False
    assert page["next_cursor"] is None


@pytest.mark.anyio
@pytest.mark.parametrize("url", ["/api/chat/3/messages", "/api/chat/1/messages?before_id=2"])
async def test_empty_history_page(chat_client, url):
    client, _ = chat_client
    response = await client.get(url)
    assert response.status_code == 200
    assert response.json() == {"items": [], "has_more": False, "next_cursor": None, "is_restricted": False}


@pytest.mark.anyio
@pytest.mark.parametrize("conversation_id", [2, 999])
async def test_history_requires_conversation_ownership(chat_client, conversation_id):
    client, _ = chat_client
    response = await client.get(f"/api/chat/{conversation_id}/messages")
    assert response.status_code == 404
    assert response.json() == {"detail": "Conversation not found"}


@pytest.mark.anyio
@pytest.mark.parametrize(
    "query", ["limit=0", "limit=101", "limit=no", "before_id=0", "before_id=-5", "before_id=2147483648"]
)
async def test_invalid_history_query(chat_client, query):
    client, _ = chat_client
    response = await client.get(f"/api/chat/1/messages?{query}")
    assert response.status_code == 422


@pytest.mark.anyio
async def test_legacy_history_returns_an_array(chat_client):
    client, _ = chat_client
    response = await client.get("/api/chat/1/chats-lists")
    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == list(range(2, 151, 2))


@pytest.mark.anyio
async def test_saved_citations_include_visible_exact_version(chat_client):
    from api.views.chat_view import _save_assistant_message

    client, session = chat_client
    now = datetime(2026, 1, 1)
    for document_id, title, clearance in (
        (1, "Canonical title", ClearanceLevel.PUBLIC),
        (2, "Restricted title", ClearanceLevel.SECRET),
        (3, "Deleted title", ClearanceLevel.PUBLIC),
    ):
        session.execute(
            DocumentModel.__table__.insert().values(
                id=document_id, title=title, clearance_level=clearance,
                is_deleted=False, department_order="Fixture", series_years=date(2026, 1, 1),
                physical_shelf_location="Shelf", document_category_id=1,
                created_by_id=1, created_at=now,
            )
        )
    for version_id, document_id, number in ((10, 1, 1), (11, 1, 2), (12, 2, 1), (13, 3, 1)):
        session.execute(
            DocumentVersion.__table__.insert().values(
                id=version_id, document_id=document_id, version_number=number,
                is_current=version_id != 10, storage_path="/fixture", file_name="fixture.pdf",
                file_extension="pdf", mime_type="application/pdf", file_size=1,
                checksum=str(version_id), status="indexed", uploaded_by_id=1,
            )
        )

    saved = await _save_assistant_message(
        ChatTestSession(session), 1, "The answer cites an older file.", 0,
        citation_sources=[
            {"document_id": 1, "document_version_id": 10, "page_number": 2},
            {"document_id": 2, "document_version_id": 12},
            {"document_id": 3, "document_version_id": 13},
        ],
        current_user=Users(id=1, is_superuser=True),
    )
    assert [citation.version_id for citation in saved.citations] == [10, 12, 13]

    session.execute(
        DocumentModel.__table__.update().where(DocumentModel.id == 3).values(is_deleted=True)
    )
    session.commit()

    response = await client.get("/api/chat/1/messages")
    assert response.status_code == 200
    item = response.json()["items"][-1]
    assert item["id"] == saved.id
    assert item["citations"] == [
        {"id": saved.citations[0].id, "document_id": 1, "version_id": 10,
         "title": "Canonical title", "page_number": 2}
    ]
    assert response.json()["items"][0]["citations"] == []


@pytest.mark.anyio
@pytest.mark.parametrize(("boundary", "expected"), [(None, 409), (3, 200)])
async def test_stream_follow_up_respects_legacy_boundary(chat_client, monkeypatch, boundary, expected):
    from api.views import chat_view

    client, session = chat_client
    calls = []

    async def stream(state, *, config, stream_mode):
        calls.append(config["configurable"]["thread_id"])
        yield "updates", {}

    monkeypatch.setattr(chat_view.app_settings, "CHAT_LEGACY_MAX_CONVERSATION_ID", boundary)
    monkeypatch.setattr(chat_view.agent_app, "astream", stream)
    monkeypatch.setattr(chat_view, "SessionLocal", lambda: nullcontext(ChatTestSession(session)))
    url = "/api/chat/talk/stream"
    first = await client.post(url, json={"content": "First question"})
    assert first.status_code == 200 and "event:done" in first.text
    meta = next(line for line in first.text.splitlines() if line.startswith("data:"))
    thread = json.loads(meta.removeprefix("data:"))["conversation_id"]
    follow_up = await client.post(url, json={"conversation_id": thread, "content": "Continue"})
    assert follow_up.status_code == expected
    if expected == 409:
        assert follow_up.json()["detail"] == chat_view.RESTRICTED_CONVERSATION_DETAIL
        assert calls == [str(thread)]
    else:
        assert "event:done" in follow_up.text
        assert calls == [str(thread), str(thread)]


@pytest.mark.anyio
async def test_conversation_list_reports_restricted_state(chat_client, monkeypatch):
    from core.configurations import app_settings

    client, _ = chat_client
    monkeypatch.setattr(app_settings, "CHAT_LEGACY_MAX_CONVERSATION_ID", None)
    response = await client.get("/api/chat/list")
    assert response.status_code == 200
    assert {item["id"] for item in response.json()} == {1, 3}
    assert all(
        item["is_restricted"] is True and item["title"] == "Restricted conversation"
        for item in response.json()
    )

    monkeypatch.setattr(app_settings, "CHAT_LEGACY_MAX_CONVERSATION_ID", 0)
    response = await client.get("/api/chat/list")
    assert response.status_code == 200
    assert {item["id"] for item in response.json()} == {1, 3}
    assert all(
        item["is_restricted"] is False and item["title"] != "Restricted conversation"
        for item in response.json()
    )
