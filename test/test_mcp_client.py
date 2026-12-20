"""Offline IDS client selection and failure behavior."""

import asyncio
from unittest.mock import AsyncMock

import pytest

from tools import mcp_client, registry
from tools.documents.search import SEARCH_UNAVAILABLE_MESSAGE


def test_local_is_default_and_override_is_per_agent(monkeypatch):
    assert type(registry.app_settings).model_fields["TOOLS_SOURCE"].default == "local"
    monkeypatch.setattr(registry.app_settings, "TOOLS_SOURCE", "local")
    local = registry.LOCAL_RESEARCH_TOOLS
    assert registry.select_archive_tools(local, None) == local
    remote = registry.select_archive_tools(local, "mcp")
    for original, wrapped in zip(local, remote, strict=True):
        assert original is not wrapped
        assert original.name == wrapped.name
        assert original.args_schema == wrapped.args_schema
    monkeypatch.setattr(registry.app_settings, "TOOLS_SOURCE", "mcp")
    assert registry.select_archive_tools(local, "local") == local


def test_failed_remote_search_never_falls_back(monkeypatch):
    failed = AsyncMock(side_effect=ConnectionError("internal detail"))
    monkeypatch.setattr(mcp_client, "call_archive", failed)
    tool = mcp_client.remote_tool(registry.search_documents)
    msg = asyncio.run(
        tool.ainvoke(
            {
                "type": "tool_call",
                "id": "test",
                "name": "search_documents",
                "args": {"query": "travel"},
            }
        )
    )
    assert msg.content == SEARCH_UNAVAILABLE_MESSAGE and msg.artifact == []
    failed.assert_awaited_once()


def test_no_identity_fails_closed():
    with pytest.raises(ValueError, match="Missing MCP"):
        mcp_client.archive_client()


def test_comparison_fetches_through_selected_backend(monkeypatch):
    from tools.analysis import compare

    local = AsyncMock(return_value=("Local", "local text"))
    remote = AsyncMock(side_effect=ConnectionError())
    monkeypatch.setattr(compare, "local_document_content", local)
    monkeypatch.setattr(compare, "comparison_input", remote)
    monkeypatch.setattr(registry.app_settings, "DOC_ANALYSIS_TOOLS_SOURCE", "mcp")
    result = asyncio.run(
        compare.compare_document_tool.ainvoke({"current_doc": "1", "doc_compare": "2"})
    )
    assert result == SEARCH_UNAVAILABLE_MESSAGE
    remote.assert_awaited_once_with("1")
    local.assert_not_awaited()
    monkeypatch.setattr(registry.app_settings, "DOC_ANALYSIS_TOOLS_SOURCE", "local")
    assert asyncio.run(compare.resolve_document_content("1")) == ("Local", "local text")
