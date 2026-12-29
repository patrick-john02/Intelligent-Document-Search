"""Optional IDS archive tools over stateless MCP HTTP. Never fall back on access failures."""

import asyncio
import logging
import time
from contextvars import ContextVar
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

from mcp.client.oauth import BearerAuth
import jwt
from cryptography.hazmat.primitives.serialization import load_pem_private_key
from langchain_core.tools import BaseTool, StructuredTool
from mcp import Client
from pydantic import BaseModel, FiniteFloat

from core.configurations import app_settings
from tools.access.permissions import current_access_principal, current_allowed_clearance, current_target_doc_ids
from tools.documents.search import SEARCH_UNAVAILABLE_MESSAGE

logger = logging.getLogger(__name__)
current_mcp_subject: ContextVar[str | None] = ContextVar(
    "current_mcp_subject", default=None
)


class Citation(BaseModel, strict=True):
    document_id: int
    document_version_id: int
    file_name: str
    page_number: int | None
    chunk_id: str | None
    score: FiniteFloat | None


@lru_cache(maxsize=1)
def _signer(path: str):
    return load_pem_private_key(Path(path).read_bytes(), password=None)


def archive_client() -> Client:
    """Capture the authenticated chat's scope before opening a per-call client."""
    user = current_mcp_subject.get()
    levels = current_allowed_clearance.get()
    targets = current_target_doc_ids.get()
    principal = current_access_principal.get()
    path = app_settings.MCP_PRIVATE_KEY_FILE
    if principal is None or user != str(principal.user_id) or not levels or not path:
        raise ValueError("Missing MCP identity or signing configuration")
    if tuple(level.lower() for level in levels) != principal.levels:
        raise ValueError("MCP clearance does not match the authenticated principal")
    url = urlsplit(app_settings.MCP_URL)
    if url.scheme != "https" and not (
        url.scheme == "http" and url.hostname in {"localhost", "127.0.0.1", "::1"}
    ):
        raise ValueError("Remote MCP requires HTTPS")
    # Every user may call MCP. The server returns only their own documents, plus what these allow.
    grants = [name for name in ("read_all", "read_public") if getattr(principal, name)]
    now = int(time.time())
    claims = {
        "iss": app_settings.MCP_ISSUER,
        "sub": user,
        "aud": "docintel-mcp",
        # Servers that predate ownership checks reject this scope instead of ignoring the grants.
        "scope": "documents:read:v2",
        "iat": now,
        "exp": now + 300,
        "clearance_levels": [level.lower() for level in levels],
        "document_grants": grants,
    }
    if targets is not None:
        claims["target_doc_ids"] = list(targets)
    token = jwt.encode(claims, _signer(path), algorithm="RS256")
    return Client(
        app_settings.MCP_URL,
        auth=BearerAuth(token),
        cache=None,
        read_timeout_seconds=45,
    )


async def _request(name: str, arguments: dict) -> tuple[str, list[dict], list[dict]]:
    async with asyncio.timeout(60), archive_client() as client:
        response = await client.call_tool(name, arguments)
    if response.is_error or not response.structured_content:
        raise RuntimeError("Archive operation failed")
    targets = current_target_doc_ids.get()
    sources = [
        Citation.model_validate(row) for row in response.structured_content["sources"]
    ]
    if targets is not None and any(s.document_id not in targets for s in sources):
        raise ValueError("Out-of-scope citation")
    text = "\n".join(block.text for block in response.content if block.type == "text")
    if not text.strip():
        raise ValueError("Empty MCP response")
    return (
        text,
        [s.model_dump() for s in sources],
        response.structured_content["results"],
    )


async def call_archive(name: str, arguments: dict) -> tuple[str, list[dict]]:
    text, sources, _ = await _request(name, arguments)
    return text, sources


async def comparison_input(reference: str) -> tuple[str, str]:
    """Use the structured passage, without the tool's human-readable headings."""
    _, sources, results = await _request(
        "fetch_document_content", {"document_ref": reference}
    )
    if not results and not sources:
        return "", ""
    if (
        len(results) != 1
        or Citation.model_validate(results[0]).model_dump() not in sources
    ):
        raise ValueError("Invalid document citation")
    return results[0]["title"], results[0]["content"]


def remote_tool(local: BaseTool) -> BaseTool:
    async def invoke(**kwargs):
        try:
            return await call_archive(local.name, kwargs)
        except Exception as exc:
            logger.warning("MCP %s unavailable (%s)", local.name, type(exc).__name__)
            return SEARCH_UNAVAILABLE_MESSAGE, []

    return StructuredTool(
        name=local.name,
        description=local.description,
        args_schema=local.args_schema,
        coroutine=invoke,
        response_format="content_and_artifact",
    )
