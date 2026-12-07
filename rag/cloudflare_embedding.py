"""Embeddings from Cloudflare Workers AI (model: @cf/qwen/qwen3-embedding-0.6b, 1024 dimensions).

- documents are embedded as-is            -> {"documents": [...]}
- search questions get a task instruction -> {"queries": [...], "instruction": "..."}

This module receives its settings as arguments and imports nothing from `core`
(core/configurations.py imports THIS file, so importing core here would be circular).
Privacy: every text passed here is sent to Cloudflare.
"""
import asyncio
import logging
import time

import httpx
from langchain_core.embeddings import Embeddings


logger = logging.getLogger(__name__)
API_URL = "https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{model}"
MAX_BATCH = 32                              # Workers AI limit: max 32 texts per request
DEFAULT_INSTRUCTION = (
    "Given a question about government accounting and archive documents, "
    "retrieve the passages that answer the question"
)
RETRY_STATUS = {429, 500, 502, 503, 504}    # rate limit / temporary server errors -> retry


class CloudflareEmbeddingsError(RuntimeError):
    """Raised when Workers AI fails, so the caller sees a clear message instead of a bad vector."""


class CloudflareWorkersAIEmbeddings(Embeddings):

    def __init__(
            self,
            account_id: str,
            api_token: str,
            model: str = "@cf/qwen/qwen3-embedding-0.6b",
            query_instruction: str = DEFAULT_INSTRUCTION,
            timeout: float = 30.0,
            max_retries: int = 2,
            transport: httpx.BaseTransport | httpx.AsyncBaseTransport | None = None,
        ):

        if not account_id or not api_token:
            raise ValueError("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env")

        self.model = model
        self.url = API_URL.format(account_id=account_id, model=model)
        self.query_instruction = query_instruction
        self.timeout = timeout
        self.max_retries = max_retries
        self._headers = {"Authorization": f"Bearer {api_token}"}
        self._transport = transport   # only used by tests (fake server); None = real internet

    # ----- helpers -----

    @staticmethod
    def _clean(texts: list[str]) -> list[str]:
        # API rejects empty strings, so send a single space instead.
        return [t if t and t.strip() else " " for t in texts]

    @staticmethod
    def _batches(texts: list[str]):
        for i in range(0, len(texts), MAX_BATCH):
            yield texts[i:i + MAX_BATCH]

    def _document_body(self, batch: list[str]) -> dict:
        return {"documents": self._clean(batch)}

    def _query_body(self, text: str) -> dict:
        return {"queries": self._clean([text]), "instruction": self.query_instruction}

    @staticmethod
    def _parse(response: httpx.Response, expected: int) -> list[list[float]]:
        try:
            payload = response.json()
        except ValueError:
            raise CloudflareEmbeddingsError(f"Workers AI returned non-JSON (HTTP {response.status_code}).")

        if response.status_code >= 400 or not payload.get("success", False):
            errors = payload.get("errors") or payload
            raise CloudflareEmbeddingsError(f"Workers AI error (HTTP {response.status_code}): {str(errors)[:300]}")

        vectors = (payload.get("result") or {}).get("data")
        if not isinstance(vectors, list) or len(vectors) != expected:
            got = len(vectors) if isinstance(vectors, list) else "none"
            raise CloudflareEmbeddingsError(f"Workers AI returned {got} vectors, expected {expected}.")
        return vectors

    # ---------- sync (LangChain requires these two) ----------

    def _post(self, client: httpx.Client, body: dict, expected: int) -> list[list[float]]:
        for attempt in range(self.max_retries + 1):
            response = client.post(self.url, json=body, headers=self._headers)
            if response.status_code in RETRY_STATUS and attempt < self.max_retries:
                logger.warning("[Embeddings] HTTP %s, retry %d", response.status_code, attempt + 1)
                time.sleep(2 ** attempt)
                continue
            return self._parse(response, expected)
        raise CloudflareEmbeddingsError("Retries exhausted.")

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        with httpx.Client(timeout=self.timeout, transport=self._transport) as client:
            vectors: list[list[float]] = []
            for batch in self._batches(texts):
                vectors.extend(self._post(client, self._document_body(batch), len(batch)))
            return vectors

    def embed_query(self, text: str) -> list[float]:
        with httpx.Client(timeout=self.timeout, transport=self._transport) as client:
            return self._post(client, self._query_body(text), 1)[0]

    # ---------- async (PGVector async_mode + the search tools use these) ----------

    async def _apost(self, client: httpx.AsyncClient, body: dict, expected: int) -> list[list[float]]:
        for attempt in range(self.max_retries + 1):
            response = await client.post(self.url, json=body, headers=self._headers)
            if response.status_code in RETRY_STATUS and attempt < self.max_retries:
                logger.warning("[Embeddings] HTTP %s, retry %d", response.status_code, attempt + 1)
                await asyncio.sleep(2 ** attempt)  # never time.sleep() inside async code
                continue
            return self._parse(response, expected)
        raise CloudflareEmbeddingsError("Retries exhausted.")

    async def aembed_documents(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        async with httpx.AsyncClient(timeout=self.timeout, transport=self._transport) as client:
            vectors: list[list[float]] = []
            for batch in self._batches(texts):
                vectors.extend(await self._apost(client, self._document_body(batch), len(batch)))
            return vectors

    async def aembed_query(self, text: str) -> list[float]:
        async with httpx.AsyncClient(timeout=self.timeout, transport=self._transport) as client:
            return (await self._apost(client, self._query_body(text), 1))[0]
