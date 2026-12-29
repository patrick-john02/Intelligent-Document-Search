"""Static checks on Alembic revisions. No database needed."""

import ast
from collections import Counter
from pathlib import Path

import pytest

VERSIONS = sorted((Path(__file__).resolve().parents[1] / "alembic/versions").glob("*.py"))


@pytest.mark.parametrize("path", VERSIONS, ids=lambda p: p.stem)
def test_functions_are_defined_once(path):
    # A second downgrade() silently replaces the first, so the rollback does nothing.
    names = Counter(
        node.name for node in ast.parse(path.read_text(encoding="utf-8")).body if isinstance(node, ast.FunctionDef)
    )
    assert names["upgrade"] == names["downgrade"] == 1
