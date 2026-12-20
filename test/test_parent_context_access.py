"""Offline regression tests for parent section access."""
import asyncio
from unittest.mock import AsyncMock, MagicMock

import pytest

import tools.documents.search as search_mod
from tools.access.permissions import current_allowed_clearance, current_target_doc_ids


@pytest.mark.parametrize(
    "levels, targets, permitted",
    [
        pytest.param(["public"], [10], False, id="above-clearance"),
        pytest.param(["public", "internal"], [20], False, id="outside-targets"),
        pytest.param(["public", "internal"], [10], True, id="authorized"),
    ],
)
def test_parent_context_access(monkeypatch, levels, targets, permitted):
    # Version 1 belongs to internal document 10. Version 2 is unrelated.
    async def resolve(allowed_clearance_levels, include_historical=False, document_ids=None):
        assert include_historical is True
        assert allowed_clearance_levels == levels
        assert document_ids == targets
        return [1, 2] if "internal" in allowed_clearance_levels and 10 in document_ids else [2]

    monkeypatch.setattr(search_mod, "resolve_authorized_version_ids", resolve)
    parent = {"parent_id": "p1", "content": "Internal section"}
    result = MagicMock()
    result.mappings.return_value.first.return_value = parent
    session_factory = MagicMock()
    execute = AsyncMock(return_value=result)
    session_factory.return_value.__aenter__.return_value.execute = execute
    monkeypatch.setattr(search_mod, "SessionLocal", session_factory)

    clearance_token = current_allowed_clearance.set(levels)
    target_token = current_target_doc_ids.set(targets)
    try:
        actual = asyncio.run(search_mod.fetch_parent_context(1, "p1"))
    finally:
        current_target_doc_ids.reset(target_token)
        current_allowed_clearance.reset(clearance_token)

    if permitted:
        assert actual == parent
        execute.assert_awaited_once()
        assert execute.await_args.args[1] == {"version_id": 1, "parent_id": "p1"}
    else:
        assert actual is None
        session_factory.assert_not_called()
