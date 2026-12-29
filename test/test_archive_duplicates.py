"""The archive review's duplicate check: signed MCP call, source switch, and never hiding a skipped check."""
from types import SimpleNamespace
from unittest.mock import AsyncMock

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from tools import mcp_client
from tools.access.permissions import (
    AccessPrincipal,
    current_access_principal,
    current_allowed_clearance,
    current_target_doc_ids,
)
from tools.analysis import detect_duplicates as local_checks
from tools.archiving import archive_tools

NOTHING_FOUND = "No duplicates found. The document appears to be new"
VERSION = SimpleNamespace(document_id=10, checksum="abc", extraction=SimpleNamespace(full_text="some text"))
MATCH = dict(
    document_id=11, document_version_id=110, title="Copy", file_name="copy.pdf",
    match_type="EXACT_HASH", similarity=1.0, reason="Identical stored file checksum",
)


def report(**changes):
    return dict(document_id=10, document_version_id=42, matches=[], skipped_checks=[]) | changes


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
def remote(monkeypatch, tmp_path):
    """The real client code against a fake server. Returns the settable response and signed claims."""
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    path = tmp_path / "private.pem"
    path.write_bytes(key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption(),
    ))
    monkeypatch.setattr(mcp_client.app_settings, "MCP_PRIVATE_KEY_FILE", str(path))
    monkeypatch.setattr(mcp_client.app_settings, "MCP_URL", "http://127.0.0.1:8001/mcp")
    monkeypatch.setattr(archive_tools.app_settings, "DUPLICATES_SOURCE", "mcp")
    state = SimpleNamespace(
        response=SimpleNamespace(is_error=False, structured_content=report()), claims=[], calls=[],
    )

    def decode(token):
        state.claims.append(jwt.decode(token, key.public_key(), algorithms=["RS256"], audience="docintel-mcp"))

    class FakeClient:
        def __init__(self, *args, **kwargs): ...
        async def __aenter__(self): return self
        async def __aexit__(self, *args): return False

        async def call_tool(self, name, arguments):
            state.calls.append((name, arguments))
            if isinstance(state.response, Exception):
                raise state.response
            return state.response

    monkeypatch.setattr(mcp_client, "BearerAuth", decode)
    monkeypatch.setattr(mcp_client, "Client", FakeClient)
    for name in ("check_hash_duplicates", "check_algorithmic_duplicates", "check_semantic_duplicates"):
        monkeypatch.setattr(archive_tools, name, AsyncMock(side_effect=AssertionError("local check ran")))
    contexts = [
        (current_access_principal, current_access_principal.set(
            AccessPrincipal(user_id=7, levels=("public", "internal"), read_all=False, read_public=True))),
        (current_allowed_clearance, current_allowed_clearance.set(["public", "internal"])),
    ]
    yield state
    for variable, token in reversed(contexts):
        variable.reset(token)


def test_local_is_the_default():
    assert type(archive_tools.app_settings).model_fields["DUPLICATES_SOURCE"].default == "local"


@pytest.mark.anyio
async def test_token_binds_the_uploader_and_one_version(remote):
    # Targets belong to chat. They must never narrow (or appear in) an archive check.
    token = current_target_doc_ids.set([99])
    try:
        data = await archive_tools._fetch_duplicates_data(42, VERSION)
    finally:
        current_target_doc_ids.reset(token)
    claims, = remote.claims
    assert remote.calls == [("find_duplicates", {})]
    assert (claims["sub"], claims["scope"], claims["archive_version_id"]) == ("7", "archive:duplicates", 42)
    assert claims["document_grants"] == ["read_public"]
    assert claims["clearance_levels"] == ["public", "internal"]
    assert "target_doc_ids" not in claims and claims["exp"] - claims["iat"] == 300
    assert data == {"text": data["text"], "duplicates": [], "skipped": []}
    assert NOTHING_FOUND in data["text"]


@pytest.mark.anyio
async def test_matches_keep_the_review_format(remote):
    remote.response.structured_content = report(matches=[MATCH])
    data = await archive_tools._fetch_duplicates_data(42, VERSION)
    assert data["duplicates"] == [
        {"document_id": 11, "title": "Copy", "match_type": "EXACT_HASH", "similarity": 1.0}
    ]
    assert 'Document #11 "Copy" (copy.pdf) | EXACT_HASH | 100%' in data["text"]


@pytest.mark.anyio
@pytest.mark.parametrize("name", [*archive_tools.REMOTE_SKIPPED_CHECKS, "a_future_check"])
async def test_a_skipped_check_never_reads_as_no_duplicates(remote, name):
    remote.response.structured_content = report(skipped_checks=[name])
    data = await archive_tools._fetch_duplicates_data(42, VERSION)
    assert len(data["skipped"]) == 1
    assert NOTHING_FOUND not in data["text"] and "incomplete" in data["text"]


@pytest.mark.anyio
@pytest.mark.parametrize("response", [
    ConnectionError("down"),
    TimeoutError(),
    SimpleNamespace(is_error=True, structured_content={}),
    SimpleNamespace(is_error=False, structured_content=None),
    SimpleNamespace(is_error=False, structured_content=report(document_version_id=43)),
    SimpleNamespace(is_error=False, structured_content=report(document_id=12)),
    SimpleNamespace(is_error=False, structured_content=report(matches=[MATCH | {"document_id": 10}])),
    SimpleNamespace(is_error=False, structured_content=report(matches=[MATCH | {"similarity": 2.0}])),
    SimpleNamespace(is_error=False, structured_content={k: v for k, v in report().items() if k != "skipped_checks"}),
])
async def test_failure_is_reported_and_never_falls_back(remote, response):
    remote.response = response
    data = await archive_tools._fetch_duplicates_data(42, VERSION)
    assert data["duplicates"] == [] and data["skipped"] == ["duplicate check (service unavailable)"]
    assert "did not run" in data["text"] and "No duplicates found" not in data["text"]


@pytest.mark.anyio
async def test_missing_uploader_is_not_signed(remote):
    token = current_access_principal.set(None)
    try:
        data = await archive_tools._fetch_duplicates_data(42, VERSION)
    finally:
        current_access_principal.reset(token)
    assert data["skipped"] and not remote.claims and not remote.calls


@pytest.mark.anyio
async def test_local_failures_are_reported_too(monkeypatch):
    """The local helpers used to swallow their errors, which read as "no duplicates"."""
    monkeypatch.setattr(archive_tools.app_settings, "DUPLICATES_SOURCE", "local")
    monkeypatch.setattr(archive_tools, "find_archive_duplicates", AsyncMock(side_effect=AssertionError("MCP ran")))

    def broken():
        raise ConnectionError("database down")

    monkeypatch.setattr(local_checks, "SessionLocal", broken)
    monkeypatch.setattr(local_checks, "resolve_authorized_version_ids", AsyncMock(return_value=[1]))
    store = SimpleNamespace(asimilarity_search_with_score=AsyncMock(side_effect=ConnectionError("embedder down")))
    monkeypatch.setattr(local_checks, "deps", SimpleNamespace(vector_store=store))
    data = await archive_tools._fetch_duplicates_data(42, VERSION)
    assert len(data["skipped"]) == 2 and NOTHING_FOUND not in data["text"]
    # The chat tool keeps its old behaviour.
    assert await local_checks.check_hash_duplicates("abc") == []
