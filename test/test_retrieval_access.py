from dataclasses import replace
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import update
from sqlalchemy.ext.asyncio import async_sessionmaker

from api.models.document import DocumentModel
from api.models.enums.docs import ClearanceLevel
from api.models.users import RolePermissions, Users
from rag import archive_store
from test.test_document_views import make_user
from test.test_search_api import postgres  # noqa: F401
from tools import mcp_client
from tools.access.permissions import current_access_principal, principal_for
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


@pytest.mark.parametrize("grants,superuser", [((), False), ((), True), (("documents:read_public",), False)])
def test_archive_client_requires_explicit_read_all(grants, superuser):
    token = current_access_principal.set(principal_for(make_user(*grants, superuser=superuser)))
    try:
        with pytest.raises(ValueError, match="explicit records read-all"):
            mcp_client.archive_client()
    finally:
        current_access_principal.reset(token)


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
