"""Reranker on Cloudflare Workers AI (model: @cf/baai/bge-reranker-base).

Why: the old reranker is an LLM on local Ollama that WRITES scores as text for 20 results on
every search (slow, heats the laptop). bge-reranker-base is a cross-encoder: it reads
(question, passage) pairs and returns one relevance score per passage.

Same interface as QwenReranker: rerank(query, candidates, top_k) -> candidates sorted by "rerank_score".
If Cloudflare fails, it returns the original RRF order, so search never breaks.
Like cloudflare_embedding.py, this module gets its settings as arguments and imports nothing from core.
"""
import logging
import math
from typing import Any

import httpx

logger = logging.getLogger(__name__)

API_URL = "https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{model}"
MAX_CONTEXT_CHARS = 1800      # bge-reranker-base reads ~512 tokens (question + passage); chunks are ~400 tokens
RETRY_STATUS = {429, 500, 502, 503, 504}


class CloudflareRerankerError(RuntimeError):
    """Raised when Workers AI fails; rerank() catches it and falls back to RRF order."""


class CloudflareReranker:

    def __init__(
            self,
            account_id: str,
            api_token: str,
            model: str = "@cf/baai/bge-reranker-base",
            enabled: bool = True,
            timeout: float = 15.0,
            max_retries: int = 1,          # every search waits for this, so keep retries low
            transport: httpx.AsyncBaseTransport | None = None,
        ):
        if not account_id or not api_token:
            raise ValueError("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env")
        self.model = model
        self.url = API_URL.format(account_id=account_id, model=model)
        self.enabled = enabled
        self.timeout = timeout
        self.max_retries = max_retries
        self._headers = {"Authorization": f"Bearer {api_token}"}
        self._transport = transport     # only used by tests (fake server)

    # ---------- public: same signature as QwenReranker.rerank ----------

    async def rerank(self, query: str, candidates: list[dict[str, Any]], top_k: int = 5) -> list[dict[str, Any]]:
        if not candidates:
            return []
        if not self.enabled or len(candidates) <= 1 or not query.strip():
            return candidates[:top_k]

        try:
            scores = await self._score(query, candidates, top_k)
        except Exception as e:
            logger.warning("[CloudflareReranker] failed (%s); falling back to RRF ranking.", e)
            return candidates[:top_k]

        ranked = []
        for idx, score in scores:
            item = candidates[idx].copy()          # never change the caller's dicts
            item["rerank_score"] = score
            ranked.append(item)
        ranked.sort(key=lambda c: c["rerank_score"], reverse=True)
        return ranked[:top_k]

    # ---------- helpers ----------

    @staticmethod
    def _context(candidate: dict[str, Any]) -> dict[str, str]:
        text = (candidate.get("content") or "").replace("\n", " ").strip()[:MAX_CONTEXT_CHARS]
        return {"text": text or " "}               # API rejects empty strings

    @staticmethod
    def _normalize(raw: list[float]) -> list[float]:
        # Cloudflare says scores "can be mapped to [0,1] by sigmoid". If they already are 0-1, keep them.
        # Sigmoid never changes the order, only makes scores comparable (useful for a "not found" threshold later).
        if all(0.0 <= s <= 1.0 for s in raw):
            return raw
        return [1.0 / (1.0 + math.exp(-s)) for s in raw]

    async def _post(self, client: httpx.AsyncClient, body: dict) -> dict:
        for attempt in range(self.max_retries + 1):
            response = await client.post(self.url, json=body, headers=self._headers)
            if response.status_code in RETRY_STATUS and attempt < self.max_retries:
                logger.warning("[CloudflareReranker] HTTP %s, retry %d", response.status_code, attempt + 1)
                continue
            try:
                payload = response.json()
            except ValueError:
                raise CloudflareRerankerError(f"non-JSON response (HTTP {response.status_code})")
            if response.status_code >= 400 or not payload.get("success", False):
                errors = payload.get("errors") or payload
                raise CloudflareRerankerError(f"HTTP {response.status_code}: {str(errors)[:300]}")
            return payload
        raise CloudflareRerankerError("Retries exhausted.")

    async def _score(self, query: str, candidates: list[dict[str, Any]], top_k: int) -> list[tuple[int, float]]:
        body = {
            "query": query,
            "contexts": [self._context(c) for c in candidates],
            "top_k": min(top_k, len(candidates)),
        }
        async with httpx.AsyncClient(timeout=self.timeout, transport=self._transport) as client:
            payload = await self._post(client, body)

        items = (payload.get("result") or {}).get("response")
        if not isinstance(items, list) or not items:
            raise CloudflareRerankerError("no scores in response")

        # "id" is the position of the passage in OUR contexts list; ignore anything out of range
        pairs = [(int(it["id"]), float(it["score"])) for it in items
                 if isinstance(it, dict) and "id" in it and "score" in it and 0 <= int(it["id"]) < len(candidates)]
        if not pairs:
            raise CloudflareRerankerError("scores did not match any candidate")

        normalized = self._normalize([s for _, s in pairs])
        return [(idx, score) for (idx, _), score in zip(pairs, normalized)]