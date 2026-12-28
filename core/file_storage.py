"""Bound and store uploaded files without using client names as disk paths."""

from dataclasses import dataclass
from hashlib import sha256
import os
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import BinaryIO
import unicodedata
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse


ALLOWED_EXTENSIONS = frozenset({
    "pdf", "doc", "docx", "ppt", "xlsx", "xls", "txt", "csv",
    "png", "jpg", "jpeg", "webp", "tiff", "bmp",
})
_CHUNK_BYTES = 1024 * 1024


@dataclass(frozen=True)
class StoredUpload:
    path: Path
    checksum: str
    size: int


def sanitize_display_name(filename: str | None) -> str:
    basename = (filename or "").replace("\\", "/").rsplit("/", 1)[-1]
    normalized = unicodedata.normalize("NFC", basename)
    name = "".join(char for char in normalized if unicodedata.category(char) != "Cc").strip()
    if name in {"", ".", ".."}:
        raise HTTPException(status_code=422, detail="A valid filename is required")
    if len(name) > 255:
        stem, dot, extension = name.rpartition(".")
        if dot and extension.lower() in ALLOWED_EXTENSIONS:
            name = stem[:255 - len(dot + extension)] + dot + extension
        else:
            name = name[:255]
    return name


def resolve_extension(filename: str) -> str:
    extension = Path(filename).suffix.lower().removeprefix(".")
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported file extension")
    return extension


def _inside(root: Path, path: Path) -> Path:
    path = path.resolve()
    if not path.is_relative_to(root):
        raise ValueError("Upload path is outside the storage root")
    return path


def _save_file(file: BinaryIO, root: Path, extension: str, max_bytes: int) -> StoredUpload:
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported file extension")

    root = root.resolve()
    temporary_directory = _inside(root, root / ".tmp")
    temporary_directory.mkdir(parents=True, exist_ok=True)
    digest = sha256()
    size = 0

    with NamedTemporaryFile(dir=temporary_directory, delete=False) as temporary:
        temporary_path = Path(temporary.name)

    try:
        with temporary_path.open("wb") as destination:
            while chunk := file.read(_CHUNK_BYTES):
                size += len(chunk)
                if size > max_bytes:
                    raise HTTPException(status_code=413, detail="Upload exceeds the configured limit")
                digest.update(chunk)
                destination.write(chunk)

        checksum = digest.hexdigest()
        target = _inside(root, root / extension / checksum / f"{uuid4().hex}.{extension}")
        target.parent.mkdir(parents=True, exist_ok=True)
        os.replace(temporary_path, target)
        return StoredUpload(target, checksum, size)
    finally:
        temporary_path.unlink(missing_ok=True)


async def save_upload(upload: UploadFile, root: Path, extension: str, max_bytes: int) -> StoredUpload:
    return await run_in_threadpool(_save_file, upload.file, root, extension, max_bytes)


async def discard(path: Path) -> None:
    await run_in_threadpool(path.unlink, missing_ok=True)


def install_upload_limit(app: FastAPI, max_bytes: int) -> None:
    @app.middleware("http")
    async def check_upload_length(request: Request, call_next):
        prefix = "/api/documents/"
        path = request.url.path.rstrip("/")
        route = path.removeprefix(prefix)
        if request.method == "POST" and path.startswith(prefix) and (
            route == "upload" or (route.count("/") == 1 and route.endswith("/new-version"))
        ):
            lengths = request.headers.getlist("content-length")
            if len(lengths) != 1 or not lengths[0].isascii() or not lengths[0].isdecimal():
                return JSONResponse({"detail": "A valid Content-Length is required"}, status_code=411)

            length = lengths[0].lstrip("0") or "0"
            limit = str(max_bytes)
            if len(length) > len(limit) or (len(length) == len(limit) and length > limit):
                return JSONResponse({"detail": "Upload exceeds the configured limit"}, status_code=413)
        return await call_next(request)
