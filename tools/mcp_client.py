"""Optional IDS archive tools over stateless MCP HTTP. Never fall back on access failures."""

import asyncio
import logging
import time
from contextvars import ContextVar
from functools import lru_cache
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from mcp.client.oauth import BearerAuth
import jwt
from cryptography.hazmat.primitives.serialization import load_pem_private_key
from langchain_core.tools import BaseTool, StructuredTool
from mcp import Client
from pydantic import BaseModel, Field, FiniteFloat

from core.configurations import app_settings
from tools.access.permissions import (
    AccessPrincipal,
    current_access_principal,
    current_allowed_clearance,
    current_target_doc_ids,
)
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


class RemoteDuplicate(BaseModel, strict=True):
    document_id: int = Field(gt=0)
    document_version_id: int = Field(gt=0)
    title: str
    file_name: str
    match_type: Literal["EXACT_HASH", "MINHASH_JACCARD", "TOKEN_DISTANCE", "SEMANTIC_SIMILARITY"]
    similarity: FiniteFloat = Field(ge=0, le=1)
    reason: str


class RemoteDuplicateReport(BaseModel, strict=True):
    """Every field is required, so a report that omits its skipped checks is rejected."""

    document_id: int
    document_version_id: int
    matches: list[RemoteDuplicate] = Field(max_length=10)
    skipped_checks: list[str]


@lru_cache(maxsize=1)
def _signer(path: str):
    return load_pem_private_key(Path(path).read_bytes(), password=None)


def _signed_client(principal: AccessPrincipal | None, scope: str, **extra: object) -> Client:
    """Sign one short-lived token with this principal's own identity, clearance and grants."""
    levels = current_allowed_clearance.get()
    path = app_settings.MCP_PRIVATE_KEY_FILE
    if principal is None or not levels or not path:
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
        "sub": str(principal.user_id),
        "aud": "docintel-mcp",
        "scope": scope,
        "iat": now,
        "exp": now + 300,
        "clearance_levels": [level.lower() for level in levels],
        "document_grants": grants,
        **extra,
    }
    token = jwt.encode(claims, _signer(path), algorithm="RS256")
    return Client(
        app_settings.MCP_URL,
        auth=BearerAuth(token),
        cache=None,
        read_timeout_seconds=45,
    )


def archive_client() -> Client:
    """Capture the authenticated chat's scope before opening a per-call client."""
    principal = current_access_principal.get()
    if principal is None or current_mcp_subject.get() != str(principal.user_id):
        raise ValueError("Missing MCP identity or signing configuration")
    targets = current_target_doc_ids.get()
    # Servers that predate ownership checks reject this scope instead of ignoring the grants.
    return _signed_client(
        principal,
        "documents:read:v2",
        **({} if targets is None else {"target_doc_ids": list(targets)}),
    )


async def find_archive_duplicates(document_id: int, version_id: int) -> RemoteDuplicateReport:
    """Check one version for duplicates as its uploader. Raises on any failure, with no fallback."""
    client = _signed_client(
        current_access_principal.get(), "archive:duplicates", archive_version_id=version_id
    )
    async with asyncio.timeout(60), client:
        response = await client.call_tool("find_duplicates", {})
    if response.is_error or not response.structured_content:
        raise RuntimeError("Duplicate check failed")
    report = RemoteDuplicateReport.model_validate(response.structured_content)
    if (report.document_id, report.document_version_id) != (document_id, version_id):
        raise ValueError("Duplicate report is for another document")
    if any(match.document_id == document_id for match in report.matches):
        raise ValueError("A document cannot duplicate itself")
    return report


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
