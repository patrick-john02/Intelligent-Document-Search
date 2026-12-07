"""Offline tests for CloudflareReranker: fake Workers AI server, no internet, no token."""
import asyncio
import json

import httpx
import pytest

from rag.cloudflare_reranker import CloudflareReranker, MAX_CONTEXT_CHARS


def candidates(n=4):
    return [{"content": f"passage {i}", "chunk_id": str(i), "relevance_score": 1.0 - i / 10} for i in range(n)]


def fake_server(calls, response=None, status=200):
    def handler(request):
        calls.append(json.loads(request.content))
        body = response if response is not None else {
            "success": True,
            "result": {"response": [{"id": 2, "score": 0.9}, {"id": 0, "score": 0.4}, {"id": 3, "score": 0.1}]},
        }
        return httpx.Response(status, json=body)
    return handler


def make(handler, **kw):
    return CloudflareReranker("acc123", "tok456", transport=httpx.MockTransport(handler), **kw)


def run(rr, query="sino ang payee?", cands=None, top_k=3):
    return asyncio.run(rr.rerank(query, cands if cands is not None else candidates(), top_k=top_k))


def test_sorts_by_score_and_maps_ids_back():
    calls = []
    out = run(make(fake_server(calls)))
    assert [c["chunk_id"] for c in out] == ["2", "0", "3"]
    assert out[0]["rerank_score"] == 0.9


def test_request_body_matches_cloudflare_format():
    calls = []
    run(make(fake_server(calls)), top_k=3)
    body = calls[0]
    assert body["query"] == "sino ang payee?"
    assert body["contexts"][1] == {"text": "passage 1"}
    assert body["top_k"] == 3


def test_does_not_modify_callers_candidates():
    calls, cands = [], candidates()
    run(make(fake_server(calls)), cands=cands)
    assert all("rerank_score" not in c for c in cands)


def test_long_and_empty_passages_are_cleaned():
    calls = []
    cands = [{"content": "x" * 5000}, {"content": ""}]
    run(make(fake_server(calls, {"success": True, "result": {"response": [{"id": 0, "score": 0.5}]}})), cands=cands)
    texts = [c["text"] for c in calls[0]["contexts"]]
    assert len(texts[0]) == MAX_CONTEXT_CHARS and texts[1] == " "


def test_raw_scores_outside_0_1_are_normalized_keeping_order():
    calls = []
    resp = {"success": True, "result": {"response": [{"id": 1, "score": 4.0}, {"id": 0, "score": -2.0}]}}
    out = run(make(fake_server(calls, resp)), top_k=2)
    assert [c["chunk_id"] for c in out] == ["1", "0"]
    assert all(0.0 <= c["rerank_score"] <= 1.0 for c in out)


def test_api_error_falls_back_to_rrf_order():
    calls = []
    out = run(make(fake_server(calls, {"success": False, "errors": [{"message": "Authentication error"}]}, status=401)))
    assert [c["chunk_id"] for c in out] == ["0", "1", "2"]
    assert len(calls) == 1          # 401 is not retried


def test_rate_limit_retried_once_then_falls_back():
    calls = []
    out = run(make(fake_server(calls, {"success": False, "errors": []}, status=429)))
    assert len(calls) == 2          # 1 try + 1 retry
    assert [c["chunk_id"] for c in out] == ["0", "1", "2"]


def test_out_of_range_ids_are_ignored():
    calls = []
    resp = {"success": True, "result": {"response": [{"id": 99, "score": 0.9}, {"id": 1, "score": 0.5}]}}
    out = run(make(fake_server(calls, resp)))
    assert [c["chunk_id"] for c in out] == ["1"]


def test_skips_the_call_when_not_needed():
    calls = []
    assert run(make(fake_server(calls)), cands=[]) == []
    assert len(run(make(fake_server(calls)), cands=candidates(1))) == 1
    assert len(run(make(fake_server(calls), enabled=False))) == 3
    assert calls == []


def test_missing_credentials_raise():
    with pytest.raises(ValueError):
        CloudflareReranker("", "tok")