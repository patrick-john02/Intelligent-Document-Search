import asyncio
from io import BytesIO
from unittest.mock import AsyncMock, Mock

import pytest
from PIL import Image

from rag import extractor


@pytest.mark.parametrize("extension", ["png", "jpg", "jpeg", "webp", "tiff", "tif", "bmp", "PNG"])
def test_raster_uses_rapidocr(monkeypatch, extension):
    kreuzberg = AsyncMock()
    box = [[0, 0], [30, 0], [30, 10], [0, 10]]
    engine = Mock(return_value=([[box, "Name", 0.60]], 0.1))
    monkeypatch.setattr(extractor, "_extract_text_kreuzberg", kreuzberg)
    monkeypatch.setattr(extractor, "ocr_engine", engine)

    buffer = BytesIO()
    with Image.new("RGB", (40, 20)) as image:
        image.save(buffer, format="PNG")

    result = asyncio.run(extractor.extract_text(buffer.getvalue(), f"scan.{extension}"))

    assert result == extractor.ExtractionResult("[?Name]", True, 0.60, "rapidocr")
    kreuzberg.assert_not_awaited()
    engine.assert_called_once()


def test_pdf_goes_to_interleaved_extractor(monkeypatch):
    kreuzberg = AsyncMock()
    pdf = Mock(return_value=("## Page 1 [Scanned Page]\n\nName", True, 0.8))
    monkeypatch.setattr(extractor, "_extract_text_kreuzberg", kreuzberg)
    monkeypatch.setattr(extractor, "extract_pdf_interleaved", pdf)

    result = asyncio.run(extractor.extract_text(b"pdf", "doc.pdf"))

    assert result == extractor.ExtractionResult("## Page 1 [Scanned Page]\n\nName", True, 0.8, "pdf_interleaved")
    kreuzberg.assert_not_awaited()
    pdf.assert_called_once_with(b"pdf")


def test_docx_tries_kreuzberg_first(monkeypatch):
    expected = extractor.ExtractionResult("Name", extractor="kreuzberg")
    kreuzberg = AsyncMock(return_value=expected)
    fallback = AsyncMock()
    monkeypatch.setattr(extractor, "_extract_text_kreuzberg", kreuzberg)
    monkeypatch.setattr(extractor, "_extract_text_fallback", fallback)

    assert asyncio.run(extractor.extract_text(b"docx", "doc.docx")) == expected
    kreuzberg.assert_awaited_once_with(b"docx", "doc.docx")
    fallback.assert_not_awaited()
