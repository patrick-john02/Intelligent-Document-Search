"""Offline tests for CloudflareWorkersAIEmbeddings: a fake Workers AI server, no internet, no token."""
import asyncio
import json

import httpx
import pytest

import rag.cloudflare_embedding as cf
from rag.cloudflare_embedding import CloudflareWorkersAIEmbeddings, CloudflareEmbeddingsError

DIM = 4


def _fake_server(calls: list, fail_first: int = 0, status: int = 429):
    """Answers like Workers AI: one vector per input text. Optionally fails the first N requests."""
    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        calls.append({"url": str(request.url), "auth": request.headers.get("authorization"), "body": body})
        if len(calls) <= fail_first:
            return httpx.Response(status, json={"success": False, "errors": [{"message": "busy"}]})
        texts = body.get("documents") or body.get("queries")
        return httpx.Response(200, json={
            "success": True, "errors": [],
            "result": {"data": [[float(i)] * DIM for i in range(len(texts))], "shape": [len(texts), DIM]},
        })
    return handler


def _client(handler, async_mode: bool, **kw):
    transport = httpx.MockTransport(handler)
    return CloudflareWorkersAIEmbeddings("acc123", "tok456", transport=transport, **kw)


@pytest.fixture(autouse=True)
def no_sleep(monkeypatch):
    # make retries instant
    monkeypatch.setattr(cf.time, "sleep", lambda s: None)
    async def _nosleep(s):
        return None
    monkeypatch.setattr(cf.asyncio, "sleep", _nosleep)


def test_url_and_auth_header():
    calls = []
    _client(_fake_server(calls), False).embed_query("hello")
    assert calls[0]["url"] == "https://api.cloudflare.com/client/v4/accounts/acc123/ai/run/@cf/qwen/qwen3-embedding-0.6b"
    assert calls[0]["auth"] == "Bearer tok456"


def test_missing_credentials_raise():
    with pytest.raises(ValueError):
        CloudflareWorkersAIEmbeddings("", "tok")


def test_sync_documents_are_batched_by_32():
    calls = []
    vectors = _client(_fake_server(calls), False).embed_documents([f"t{i}" for i in range(40)])
    assert len(vectors) == 40
    assert [len(c["body"]["documents"]) for c in calls] == [32, 8]


def test_async_documents_are_batched_by_32():
    calls = []
    vectors = asyncio.run(_client(_fake_server(calls), True).aembed_documents([f"t{i}" for i in range(40)]))
    assert len(vectors) == 40
    assert [len(c["body"]["documents"]) for c in calls] == [32, 8]


def test_query_sends_instruction_and_documents_do_not():
    calls = []
    emb = _client(_fake_server(calls), False)
    q = emb.embed_query("sino ang payee?")
    emb.embed_documents(["voucher"])
    assert len(q) == DIM
    assert calls[0]["body"]["queries"] == ["sino ang payee?"] and "instruction" in calls[0]["body"]
    assert "instruction" not in calls[1]["body"] and "queries" not in calls[1]["body"]


def test_empty_strings_are_replaced():
    calls = []
    _client(_fake_server(calls), False).embed_documents(["", "  ", "ok"])
    assert calls[0]["body"]["documents"] == [" ", " ", "ok"]


def test_empty_input_makes_no_request():
    calls = []
    emb = _client(_fake_server(calls), False)
    assert emb.embed_documents([]) == []
    assert asyncio.run(emb.aembed_documents([])) == []
    assert calls == []


def test_retries_on_429_then_succeeds():
    calls = []
    q = asyncio.run(_client(_fake_server(calls, fail_first=2), True).aembed_query("x"))
    assert len(q) == DIM and len(calls) == 3


def test_gives_up_after_retries_with_cloudflare_message():
    calls = []
    with pytest.raises(CloudflareEmbeddingsError, match="busy"):
        _client(_fake_server(calls, fail_first=99), False).embed_query("x")
    assert len(calls) == 3   # 1 try + 2 retries


def test_auth_error_is_not_retried():
    calls = []
    with pytest.raises(CloudflareEmbeddingsError, match="HTTP 401"):
        _client(_fake_server(calls, fail_first=99, status=401), False).embed_query("x")
    assert len(calls) == 1


def test_wrong_vector_count_raises():
    def handler(request):
        return httpx.Response(200, json={"success": True, "result": {"data": [[0.0] * DIM]}})
    with pytest.raises(CloudflareEmbeddingsError, match="expected 2"):
        _client(handler, False).embed_documents(["a", "b"])
