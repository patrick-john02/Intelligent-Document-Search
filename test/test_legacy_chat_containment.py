from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from langchain_core.messages import AIMessage
from sqlalchemy.ext.asyncio import async_sessionmaker

from api.models.conversations import ChatMessages, ChatMessageSources, Conversation, GeneratedReports
from api.views import dashboard
from core.configurations import app_settings
from test.test_search_api import postgres  # noqa: F401


pytestmark = [pytest.mark.anyio, pytest.mark.security_db]
STAMP = datetime(2026, 1, 1)


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def legacy_api(postgres, monkeypatch):  # noqa: F811
    from api.views import chat_view

    sessions = async_sessionmaker(postgres)
    async with sessions() as db:
        legacy = Conversation(user_id=1, title="Legacy original", created_at=STAMP)
        fresh = Conversation(user_id=1, title="Fresh title", created_at=STAMP)
        db.add_all([legacy, fresh])
        await db.flush()
        legacy_id, fresh_id = legacy.id, fresh.id
        question = ChatMessages(
            conversation_id=legacy_id, sender_type="user", content="Legacy question",
            tokens_used=0, created_at=STAMP,
        )
        answer = ChatMessages(
            conversation_id=legacy_id, sender_type="assistant", content="Legacy answer",
            is_helpful=True, tokens_used=0, created_at=STAMP,
        )
        db.add_all([question, answer, ChatMessages(
            conversation_id=fresh_id, sender_type="user", content="Fresh message",
            tokens_used=0, created_at=STAMP,
        )])
        report = GeneratedReports(
            conversation_id=legacy_id, created_by_id=1, title="Legacy report", report_content="Original report",
        )
        db.add(report)
        await db.flush()
        answer_id, report_id = answer.id, report.id
        db.add(ChatMessageSources(
            message_id=answer_id, document_version_id=21, cited_text_snippet="cited content", created_at=STAMP,
        ))
        await db.commit()

    monkeypatch.setattr(app_settings, "CHAT_LEGACY_MAX_CONVERSATION_ID", legacy_id)
    graph = SimpleNamespace(ainvoke=AsyncMock(return_value={"messages": [AIMessage(content="New reply")]}))
    monkeypatch.setattr(chat_view, "agent_app", graph)
    app = FastAPI()
    app.include_router(chat_view.router, prefix="/api")
    app.include_router(dashboard.router, prefix="/api")

    async def get_db():
        async with sessions() as db:
            yield db

    app.dependency_overrides[chat_view.get_db] = get_db
    app.dependency_overrides[chat_view.get_current_active_user] = lambda: SimpleNamespace(
        id=1, is_superuser=False, system_role=None, first_name="Test", last_name="User",
        position="staff", office="test",
    )
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test/api") as client:
        yield client, legacy_id, fresh_id, answer_id, report_id, graph, sessions


async def test_legacy_reads_mask_titles_messages_reports_and_citations(legacy_api):
    client, old, new, _, _, _, _ = legacy_api
    conversations = {row["id"]: row for row in (await client.get("chat/list")).json()}
    assert conversations[old]["title"] == "Restricted conversation"
    assert conversations[old]["is_restricted"] is True
    assert conversations[new]["title"] == "Fresh title"
    assert conversations[new]["is_restricted"] is False
    for endpoint in ("messages", "chats-lists"):
        response = await client.get(f"chat/{old}/{endpoint}")
        assert response.status_code == 200
        payload = response.json()
        if endpoint == "messages":
            assert payload["is_restricted"] is True
            payload = payload["items"]
        assert len(payload) == 2
        for message in payload:
            assert message["content"] == "This message is restricted following a security update."
            assert message["citations"] == []
            assert message["is_helpful"] is None
    latest = (await client.get(f"chat/{new}/messages")).json()
    assert latest["is_restricted"] is False
    assert latest["items"][0]["content"] == "Fresh message"
    report, = (await client.get(f"chat/{old}/reports")).json()
    assert report["title"] == "Restricted report"
    assert report["report_content"] == "This message is restricted following a security update."
    assert (await client.get("dashboard/recent-citations")).json() == []


async def test_legacy_write_routes_reject_before_mutation_and_graph(legacy_api):
    from sqlalchemy import func, select

    client, old, _, answer_id, report_id, graph, sessions = legacy_api
    for method, path, payload in [
        ("POST", "chat/talk", {"conversation_id": old, "content": "Continue"}),
        ("POST", "chat/talk/stream", {"conversation_id": old, "content": "Continue"}),
        ("PATCH", f"chat/{old}", {"title": "Renamed"}),
        ("DELETE", f"chat/delete/{old}", None),
        ("PATCH", f"chat/messages/{answer_id}/feedback", {"is_helpful": False}),
        ("POST", f"chat/{old}/reports", {"title": "New report", "report_content": "New"}),
    ]:
        response = await client.request(method, path, json=payload)
        assert response.status_code == 409
        assert response.json()["detail"] == (
            "This conversation is restricted following a security update. Start a new conversation to continue."
        )
    graph.ainvoke.assert_not_awaited()
    async with sessions() as db:
        assert (await db.get(Conversation, old)).title == "Legacy original"
        assert (await db.get(ChatMessages, answer_id)).content == "Legacy answer"
        assert (await db.get(ChatMessages, answer_id)).is_helpful
        assert (await db.get(GeneratedReports, report_id)).report_content == "Original report"
        assert await db.scalar(select(func.count(ChatMessages.id))) == 3
        assert await db.scalar(select(func.count(ChatMessageSources.id))) == 1
        assert await db.scalar(select(func.count(GeneratedReports.id))) == 1


async def test_new_thread_and_unset_boundary(legacy_api, monkeypatch):
    client, old, _, _, _, graph, _ = legacy_api
    response = await client.post("chat/talk", json={"content": "A new question"})
    assert response.status_code == 201
    new_id = response.json()["conversation_id"]
    assert new_id > old
    assert graph.ainvoke.await_args.kwargs["config"]["configurable"]["thread_id"] == str(new_id)
    monkeypatch.setattr(app_settings, "CHAT_LEGACY_MAX_CONVERSATION_ID", None)
    assert all(item["is_restricted"] for item in (await client.get("chat/list")).json())
    assert (await client.get("dashboard/recent-citations")).json() == []
