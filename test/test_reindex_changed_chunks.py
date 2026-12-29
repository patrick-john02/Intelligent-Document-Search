import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from rag.chunker import chunk_document
from rag.metadata import DocumentMetadata
from scripts import reindex_changed_chunks as script


TABLE = """\
| Item | Qty | Cost | Col4 | Col5 | Col6 | Col7 |
|---|---|---|---|---|---|---|
| Desk | 1 | 9 | | | | |
| Chair | 2 | 8 | | | | |
| Lamp | 3 | 7 | Fragile | | | |
"""


def test_chunk_document_preserves_table_headers_and_values():
    metadata = DocumentMetadata(1, 2, 1, "public", file_name="")
    result = chunk_document(TABLE, metadata)

    assert any("Item: Lamp | Qty: 3 | Cost: 7 | Col4: Fragile" in chunk.content
               for chunk in result.chunks)


@pytest.mark.parametrize(("old", "expected"), [
    ([(0, "Synthetic paragraph.")], 0),
    ([(0, "Old paragraph.")], 1),
    ([], 1),
    ([(0, "Synthetic paragraph."), (1, "Obsolete second chunk.")], 1),
    ([(1, "Synthetic paragraph.")], 2),
])
def test_compare_counts_changed_chunk_indexes(old, expected):
    result = script.compare_chunks(2, "public", old, "Synthetic paragraph.", 1, 1)
    assert result == script.Comparison(2, "public", len(old), 1, expected, False)


def test_inventory_starts_read_only_and_only_loads_eligible_content(capsys):
    eligible = SimpleNamespace(id=2, document_id=1, version_number=1, clearance="internal", skip_reason=None)
    skipped = SimpleNamespace(id=3, skip_reason="no stored vectors")
    session = AsyncMock()
    session.execute.side_effect = [
        None,
        SimpleNamespace(tuples=lambda: [(1024, 1)]),
        SimpleNamespace(all=lambda: [eligible, skipped]),
        SimpleNamespace(scalar_one=lambda: TABLE),
        [(0, "Synthetic old content")],
    ]

    sizes, eligibility, comparisons = asyncio.run(script.inspect_versions(session, None))

    assert session.execute.await_args_list[0].args == (script.READ_ONLY,)
    assert str(script.READ_ONLY) == "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"
    assert [call.args[1] for call in session.execute.await_args_list[3:]] == [{"version_id": 2}] * 2
    session.commit.assert_not_awaited()
    assert comparisons == [script.Comparison(2, "internal", 1, 1, 1, True)]
    script.report_inventory(sizes, eligibility, comparisons, None)
    assert capsys.readouterr().out.splitlines() == [
        "Stored vector dimensions and counts: {1024: 1}",
        "Skipped version 3: no stored vectors",
        "Version 2: clearance=internal old=1 new=1 changed=1 table=yes",
        "Compared: 1; affected: 1; affected with tables: 1",
    ]


def test_apply_guards_require_selection_and_explicit_cloudflare_permission():
    assert script.apply_guard(None, "ollama", False)
    assert script.apply_guard([2], "cloudflare", False)
    assert script.apply_guard([2], "cloudflare", True) is None
    assert script.apply_guard([2], "ollama", False) is None


def test_apply_selection_rejects_unknown_and_ineligible_ids():
    assert script.parse_version_ids("2, 3, 4, 2") == [2, 3, 4]
    assert script.rejected_versions([2, 3, 4], {2: None, 3: "no stored vectors"}) == {
        3: "no stored vectors",
        4: "unknown version",
    }
