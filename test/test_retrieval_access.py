from dataclasses import replace
from types import SimpleNamespace
from unittest.mock import AsyncMock

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from sqlalchemy import update
from sqlalchemy.ext.asyncio import async_sessionmaker

from api.models.document import DocumentModel
from api.models.enums.docs import ClearanceLevel
from api.models.users import RolePermissions, Users
from rag import archive_store
from test.test_document_views import make_user
from test.test_search_api import postgres  # noqa: F401
from tools import mcp_client
from tools.access.permissions import current_access_principal, current_allowed_clearance, principal_for
from tools.documents import search


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
@pytest.mark.security_db
@pytest.mark.parametrize("user,allowed", [
    (make_user(), {21}),
    (make_user("document:read_public"), {11, 12, 21}),
    (make_user("documents.read_all"), {11, 12, 21, 31}),
    (make_user(superuser=True), {21, 41}),
])
async def test_version_resolver_applies_principal_and_live_clearance(postgres, monkeypatch, user, allowed):
    sessions = async_sessionmaker(postgres)
    monkeypatch.setattr(search, "SessionLocal", sessions)
    principal = principal_for(user)
    token = current_access_principal.set(principal)
    try:
        levels = list(principal.levels)
        assert set(await search.resolve_authorized_version_ids(levels)) == allowed
        async with sessions.begin() as db:
            await db.execute(update(DocumentModel).where(DocumentModel.id == 2).values(
                clearance_level=ClearanceLevel.TOP_SECRET,
            ))
        assert set(await search.resolve_authorized_version_ids(levels)) == (
            allowed if principal.levels[-1] == "top_secret" else allowed - {21}
        )
    finally:
        current_access_principal.reset(token)


@pytest.mark.anyio
@pytest.mark.security_db
async def test_uploader_principal_loads_explicit_grants_and_denies_inactive(postgres, monkeypatch):
    sessions = async_sessionmaker(postgres)
    monkeypatch.setattr(archive_store, "SessionLocal", sessions)
    async with sessions.begin() as db:
        db.add(RolePermissions(role_id=1, permission_name="documents.read_all"))
    principal = await archive_store.get_uploader_principal(21)
    assert principal.user_id == 1
    assert principal.read_all
    assert not principal.read_public
    assert await archive_store.get_uploader_principal(-1) is None
    async with sessions.begin() as db:
        await db.execute(update(Users).where(Users.id == 1).values(is_active=False))
    assert await archive_store.get_uploader_principal(21) is None


@pytest.mark.anyio
async def test_unset_principal_prevents_version_lookup(monkeypatch):
    session = AsyncMock(side_effect=AssertionError("No database lookup allowed"))
    monkeypatch.setattr(search, "SessionLocal", session)
    assert await search.resolve_authorized_version_ids(["public"]) == []


@pytest.mark.parametrize("grants,superuser,signed", [
    ((), False, []),
    ((), True, []),
    (("documents:read_public",), False, ["read_public"]),
    (("documents.read_all",), False, ["read_all"]),
    (("documents:read_all", "documents:read_public"), False, ["read_all", "read_public"]),
])
def test_archive_client_signs_the_callers_own_grants(monkeypatch, tmp_path, grants, superuser, signed):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    path = tmp_path / "private.pem"
    path.write_bytes(key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption(),
    ))
    monkeypatch.setattr(mcp_client.app_settings, "MCP_PRIVATE_KEY_FILE", str(path))
    monkeypatch.setattr(mcp_client.app_settings, "MCP_URL", "http://127.0.0.1:8001/mcp")
    tokens = []
    monkeypatch.setattr(mcp_client, "BearerAuth", tokens.append)
    monkeypatch.setattr(mcp_client, "Client", lambda *args, **kwargs: None)

    principal = principal_for(make_user(*grants, user_id=7, superuser=superuser))
    contexts = [
        (current_access_principal, current_access_principal.set(principal)),
        (current_allowed_clearance, current_allowed_clearance.set(list(principal.levels))),
        (mcp_client.current_mcp_subject, mcp_client.current_mcp_subject.set("7")),
    ]
    try:
        mcp_client.archive_client()
        # Another user's identity must never be signed with this principal's grants.
        mcp_client.current_mcp_subject.set("8")
        with pytest.raises(ValueError, match="Missing MCP identity"):
            mcp_client.archive_client()
    finally:
        for variable, token in reversed(contexts):
            variable.reset(token)

    claims, = [jwt.decode(t, key.public_key(), algorithms=["RS256"], audience="docintel-mcp") for t in tokens]
    assert claims["sub"] == "7"
    assert claims["scope"] == "documents:read:v2"
    assert claims["document_grants"] == signed
    assert claims["clearance_levels"] == list(principal.levels)
    assert "target_doc_ids" not in claims


@pytest.mark.anyio
@pytest.mark.security_db
async def test_target_cache_separates_users_and_grants(postgres, monkeypatch):
    from agents import nodes

    monkeypatch.setattr(nodes, "SessionLocal", async_sessionmaker(postgres))
    monkeypatch.setattr(nodes, "_targets_cache", {})
    owner = principal_for(make_user(user_id=2))
    for principal, visible in [
        (owner, True),
        (replace(owner, user_id=1), False),
        (replace(owner, user_id=1, read_all=True), True),
    ]:
        token = current_access_principal.set(principal)
        try:
            assert bool(await nodes._load_targets([3])) is visible
        finally:
            current_access_principal.reset(token)


@pytest.mark.anyio
@pytest.mark.security_db
@pytest.mark.parametrize("grants,visible", [
    ((), {2}),
    (("document:read_public",), {1, 2}),
    (("documents.read_all",), {1, 2, 3}),
])
async def test_chat_and_dashboard_use_record_grants(postgres, grants, visible):
    from fastapi import FastAPI
    from httpx import ASGITransport, AsyncClient
    from api.views import chat_view, dashboard

    app = FastAPI()
    app.include_router(chat_view.router)
    app.include_router(dashboard.router)
    user = make_user(*grants)
    sessions = async_sessionmaker(postgres)

    async def get_db():
        async with sessions() as db:
            yield db

    app.dependency_overrides[chat_view.get_db] = get_db
    app.dependency_overrides[chat_view.get_current_active_user] = lambda: user
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        mentions = await client.get("/chat/mentionable-documents")
        assert mentions.status_code == 200
        assert {item["id"] for item in mentions.json()} == visible
        documents = await client.get("/dashboard/recent-documents")
        assert documents.status_code == 200
        assert {item["id"] for item in documents.json()} == visible | {7, 8}
        response = await client.post("/chat/talk", json={"content": "Review", "attachment_ids": [5]})
        assert response.status_code == 404


@pytest.mark.anyio
async def test_chat_returned_artifacts_match_authorized_citations():
    from api.schema.chat_schema import ChatCitationResponse
    from api.views.chat_view import _authorized_source_artifacts

    authorized = ChatCitationResponse(id=1, document_id=2, version_id=21, title="Allowed", page_number=None)
    allowed = {"document_id": 2, "document_version_id": 21}
    artifacts = [
        allowed,
        {"document_id": 2, "document_version_id": 22, "file_name": "unapproved"},
        {"document_id": 1, "document_version_id": 21},
        {"document_id": 3},
    ]
    assert _authorized_source_artifacts(artifacts, [authorized]) == [allowed]
    assert _authorized_source_artifacts(artifacts, []) == []


@pytest.mark.anyio
async def test_runner_uses_uploader_principal_and_restores_context(monkeypatch):
    from agents.archiving_agent import runner

    uploader = principal_for(make_user("document:read_public", user_id=2))
    inherited = principal_for(make_user("documents:read_all", superuser=True))
    load = AsyncMock(return_value=uploader)
    monkeypatch.setattr(runner, "get_uploader_principal", load)
    monkeypatch.setattr(runner, "_fast_path_enabled", lambda: True)
    monkeypatch.setattr(runner, "_can_use_fast_path", lambda _: True)
    proposal = SimpleNamespace(summary="Synthetic review")
    monkeypatch.setattr(runner, "_build_fast_path_proposal", lambda _: proposal)
    monkeypatch.setattr(runner, "_apply_guardrails", lambda result, _: result)

    async def inspect_dossier(version_id):
        assert version_id == 21
        assert current_access_principal.get() == uploader
        assert current_allowed_clearance.get() == list(uploader.levels)
        return object()

    dossier = AsyncMock(side_effect=inspect_dossier)
    monkeypatch.setattr(runner, "build_archive_dossier", dossier)
    access_token = current_access_principal.set(inherited)
    levels_token = current_allowed_clearance.set(list(inherited.levels))
    try:
        assert (await runner.run_alon(21)).proposal is proposal
        assert current_access_principal.get() == inherited
        assert current_allowed_clearance.get() == list(inherited.levels)
        load.return_value = None
        assert (await runner.run_alon(21)).proposal is None
        dossier.assert_awaited_once_with(21)
    finally:
        current_allowed_clearance.reset(levels_token)
        current_access_principal.reset(access_token)
