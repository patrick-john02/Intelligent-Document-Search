"""Offline tests for scripts/reembed_vectors.py: fake database + fake embedder, no Postgres, no Cloudflare."""
import asyncio
import sys
from types import SimpleNamespace

import pytest

import scripts.reembed_vectors as rv

DIM = 4


# ---------- fakes ----------

class FakeResult:
    def __init__(self, rows=None, rowcount=0):
        self._rows = rows or []
        self.rowcount = rowcount

    def all(self):
        return self._rows


class FakeDB:
    """Shared state for every fake session: what is stored, and what the script did."""
    def __init__(self, versions, chunks, dims):
        self.versions = versions      # rows returned by LIST_SQL
        self.chunks = chunks          # {"3": [row, row]} returned by CHUNKS_SQL
        self.dims = dims              # rows returned by DIMS_SQL
        self.updates = []             # params of every UPDATE
        self.deletes = []             # params of every DELETE
        self.commits = 0


class FakeSession:
    def __init__(self, db: FakeDB):
        self.db = db

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    async def execute(self, stmt, params=None):
        if stmt is rv.LIST_SQL:
            return FakeResult(self.db.versions)
        if stmt is rv.CHUNKS_SQL:
            return FakeResult(self.db.chunks.get(params["vid"], []))
        if stmt is rv.UPDATE_SQL:
            self.db.updates.extend(params)          # executemany: a list of dicts
            return FakeResult(rowcount=len(params))
        if stmt is rv.DELETE_UNSELECTED_SQL:
            self.db.deletes.append(params)
            return FakeResult(rowcount=7)
        if stmt is rv.DIMS_SQL:
            return FakeResult(self.db.dims)
        raise AssertionError(f"unexpected SQL: {stmt}")

    async def commit(self):
        self.db.commits += 1


class FakeEmbedder:
    def __init__(self, short_by: int = 0):
        self.calls = []
        self.short_by = short_by      # return fewer vectors than texts, to test the safety check

    async def aembed_documents(self, texts):
        self.calls.append(list(texts))
        return [[0.5] * DIM for _ in range(len(texts) - self.short_by)]


def version(vid, chunks=2, dims=768, title="Memo", clearance="public"):
    return SimpleNamespace(version_id=vid, chunks=chunks, chars=400, dims=dims, title=title, clearance=clearance)


def chunk(cid, text="some chunk text"):
    return SimpleNamespace(id=cid, document=text)


@pytest.fixture
def setup(monkeypatch):
    """Install the fakes. Returns a function so each test can choose its data."""
    def _install(versions=None, chunks=None, dims=None, embedder=None):
        db = FakeDB(
            versions=versions if versions is not None else [version("3"), version("5")],
            chunks=chunks if chunks is not None else {"3": [chunk("a"), chunk("b")], "5": [chunk("c")]},
            dims=dims if dims is not None else [SimpleNamespace(dims=1024, count=3)],
        )
        emb = embedder or FakeEmbedder()
        monkeypatch.setattr(rv, "SessionLocal", lambda: FakeSession(db))
        monkeypatch.setattr(rv, "embedding_model", emb)
        return db, emb
    return _install


def run_main(monkeypatch, *args):
    monkeypatch.setattr(sys, "argv", ["reembed_vectors", *args])
    asyncio.run(rv.main())


# ---------- small helpers ----------

def test_to_pgvector_format():
    assert rv._to_pgvector([1, 0.5, -2]) == "[1.0,0.5,-2.0]"


# ---------- reembed_version ----------

def test_reembed_version_updates_every_chunk(setup):
    db, emb = setup()
    count = asyncio.run(rv.reembed_version("3"))

    assert count == 2
    assert emb.calls == [["some chunk text", "some chunk text"]]
    assert [u["id"] for u in db.updates] == ["a", "b"]
    assert db.updates[0]["vec"] == "[0.5,0.5,0.5,0.5]"
    assert db.commits == 1


def test_reembed_version_without_chunks_does_nothing(setup):
    db, emb = setup(chunks={})
    assert asyncio.run(rv.reembed_version("3")) == 0
    assert emb.calls == [] and db.updates == [] and db.commits == 0


def test_wrong_vector_count_raises_and_writes_nothing(setup):
    db, _ = setup(embedder=FakeEmbedder(short_by=1))
    with pytest.raises(RuntimeError, match="1 vectors for 2 chunks"):
        asyncio.run(rv.reembed_version("3"))
    assert db.updates == [] and db.commits == 0


# ---------- main(): safety of the command-line flow ----------

def test_list_only_writes_nothing(setup, monkeypatch, capsys):
    db, emb = setup()
    run_main(monkeypatch, "--list")
    out = capsys.readouterr().out
    assert "Memo" in out and "public" in out          # clearance is shown so you can choose
    assert emb.calls == [] and db.updates == [] and db.deletes == []


def test_dry_run_is_the_default(setup, monkeypatch, capsys):
    db, emb = setup()
    run_main(monkeypatch, "--version-ids", "3")
    assert "Dry run only" in capsys.readouterr().out
    assert emb.calls == [] and db.updates == [] and db.deletes == []


def test_unknown_version_ids_stop_before_writing(setup, monkeypatch, capsys):
    db, emb = setup()
    run_main(monkeypatch, "--version-ids", "99", "--apply")
    assert "Unknown version ids" in capsys.readouterr().out
    assert emb.calls == [] and db.updates == []


def test_no_versions_chosen_does_nothing(setup, monkeypatch, capsys):
    db, emb = setup()
    run_main(monkeypatch, "--apply")
    assert "Choose versions" in capsys.readouterr().out
    assert emb.calls == [] and db.updates == []


def test_apply_reembeds_only_chosen_and_deletes_the_rest(setup, monkeypatch, capsys):
    db, emb = setup()
    run_main(monkeypatch, "--version-ids", "3", "--apply", "--delete-unselected")
    out = capsys.readouterr().out

    assert [u["id"] for u in db.updates] == ["a", "b"]    # only version 3's chunks
    assert len(emb.calls) == 1                             # version 5 was never sent to the embedder
    assert db.deletes == [{"keep": ["3"]}]
    assert "All vectors have the same size" in out


def test_apply_without_delete_warns_about_mixed_sizes(setup, monkeypatch, capsys):
    db, _ = setup(dims=[SimpleNamespace(dims=1024, count=2), SimpleNamespace(dims=768, count=1)])
    run_main(monkeypatch, "--version-ids", "3", "--apply")
    out = capsys.readouterr().out
    assert db.deletes == []
    assert "Mixed vector sizes remain" in out