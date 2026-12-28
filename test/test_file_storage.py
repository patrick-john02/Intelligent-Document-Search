from hashlib import sha256
from io import BytesIO

import pytest
from fastapi import FastAPI, HTTPException, UploadFile
from httpx import ASGITransport, AsyncClient

from core.file_storage import install_upload_limit, resolve_extension, sanitize_display_name, save_upload


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.parametrize("name,expected", [
    ("../../report.PDF", "report.PDF"),
    (r"C:\private\report.pdf", "report.pdf"),
    ("re\x00port.pdf", "report.pdf"),
    ("cafe\u0301.pdf", "caf\u00e9.pdf"),
])
def test_display_name_is_safe(name, expected):
    assert sanitize_display_name(name) == expected
    assert resolve_extension(expected) == "pdf"


@pytest.mark.anyio
async def test_saved_uploads_have_distinct_paths_and_expected_hash(tmp_path):
    data = b"synthetic record"
    first = await save_upload(UploadFile(BytesIO(data)), tmp_path, "pdf", len(data))
    second = await save_upload(UploadFile(BytesIO(data)), tmp_path, "pdf", len(data))
    assert first.path != second.path
    assert first.checksum == second.checksum == sha256(data).hexdigest()
    assert first.size == second.size == len(data)
    assert first.path.is_relative_to(tmp_path)
    assert first.path.read_bytes() == data


@pytest.mark.anyio
async def test_oversized_upload_cleans_partial_file(tmp_path):
    with pytest.raises(HTTPException) as caught:
        await save_upload(UploadFile(BytesIO(b"too long")), tmp_path, "pdf", 4)
    assert caught.value.status_code == 413
    assert not any(path.is_file() for path in tmp_path.rglob("*"))


@pytest.mark.anyio
async def test_upload_limit_checks_length_before_handler():
    app = FastAPI()
    install_upload_limit(app, 4)

    @app.post("/api/documents/upload")
    async def upload():
        return {"accepted": True}

    async def stream():
        yield b"body"

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        assert (await client.post("/api/documents/upload", content=stream())).status_code == 411
        assert (await client.post("/api/documents/upload", content=b"too long")).status_code == 413
        assert (await client.post("/api/documents/upload", content=b"body")).status_code == 200
