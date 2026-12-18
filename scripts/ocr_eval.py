"""Evaluate OCR on local documents paired with hand-checked transcripts.

Each image or PDF needs a same-stem .txt file. Separate PDF pages with form
feeds, including empty pages. Optional .fields.json files map field groups to
lists of expected strings. JSON reports contain recognized text and stay local.
Run each evaluation in a fresh process for a comparable peak RSS reading. The
timing summary takes the median of each document's elapsed time per page.
"""

import argparse
import hashlib
import json
import os
import re
import sys
from importlib.metadata import version
from pathlib import Path
from statistics import median
from time import perf_counter
from typing import TypedDict
from unittest.mock import patch

import jiwer
from PIL import Image, ImageDraw
from pypdfium2 import PdfDocument

from rag.text_quality import UNCERTAIN_SPAN


class BoxDiagnostic(TypedDict):
    score: float
    recognized_text: str


def normalize(text: str) -> str:
    text = re.sub(r"^## Page \d+(?: \[Scanned Page\])?[^\S\r\n]*\r?$", "", text, flags=re.M)
    text = UNCERTAIN_SPAN.sub(r"\1", text).replace(" | ", " ")
    return " ".join(text.casefold().split())


def peak_rss_mib() -> float:
    if sys.platform == "win32":
        from psutil import Process

        return Process().memory_info().peak_wset / 1024**2

    from resource import RUSAGE_SELF, getrusage

    rss = getrusage(RUSAGE_SELF).ru_maxrss
    return rss / (1024**2 if sys.platform == "darwin" else 1024)


def extract_with_diagnostics(data: bytes, is_pdf: bool) -> tuple[
    str, float, int, dict[int, tuple[str, float]], dict[int, list[BoxDiagnostic]], float
]:
    from rag import extractor

    # Wrap the real legacy engine and page loop in this single-threaded CLI.
    # Capturing the physical page index preserves alignment when output omits a
    # blank page, and wrapping the engine captures boxes before app filtering.
    engine = extractor.ocr_engine
    ocr_page = extractor._ocr_pil_image_with_score
    page_number = 1
    page_count = 0 if is_pdf else 1
    attempts: dict[int, tuple[str, float]] = {}
    boxes: dict[int, list[BoxDiagnostic]] = {}

    class TracedPdf(PdfDocument):
        def __getitem__(self, index: int):
            nonlocal page_number, page_count
            page_number = index + 1
            page_count = len(self)
            return super().__getitem__(index)

    def trace_boxes(image: Image.Image):
        lines, elapsed = engine(image)
        boxes[page_number] = [
            {"score": float(line[2]), "recognized_text": str(line[1])}
            for line in lines or []
            if len(line) > 2 and line[2] is not None
        ]
        return lines, elapsed

    def trace_page(image: Image.Image) -> tuple[str, float]:
        result = ocr_page(image)
        attempts[page_number] = result
        return result

    with (
        patch.object(extractor, "ocr_engine", trace_boxes),
        patch.object(extractor, "_ocr_pil_image_with_score", trace_page),
        patch.object(extractor.pdfium, "PdfDocument", TracedPdf),
    ):
        start = perf_counter()
        if is_pdf:
            text, _, score = extractor.extract_pdf_interleaved(data)
        else:
            text, score = extractor._extract_from_image_bytes(data)
        elapsed = perf_counter() - start

    return text, score, page_count, attempts, boxes, elapsed


def evaluate_item(path: Path) -> tuple[dict, list[str], list[str]]:
    from rag.extractor import split_page

    data = path.read_bytes()
    is_pdf = path.suffix.lower() == ".pdf"
    transcript = path.with_suffix(".txt").read_text(encoding="utf-8-sig")
    references = [normalize(page) for page in transcript.split("\f")] if is_pdf else [normalize(transcript)]
    text, score, page_count, attempts, boxes, elapsed = extract_with_diagnostics(data, is_pdf)
    if (is_pdf and not page_count) or (not is_pdf and not attempts):
        raise ValueError(f"{path.name}: the extractor could not read the document")
    if attempts.keys() != boxes.keys() or (is_pdf and not text and score == 0):
        raise ValueError(f"{path.name}: extraction failed before diagnostics could be collected")
    if page_count != len(references):
        raise ValueError(f"{path.name}: expected {page_count} transcript pages, got {len(references)}")

    extracted = {page["page"]: page for page in split_page(text)} if is_pdf else {
        1: {"text": text, "is_ocr": True}
    }
    hypotheses = []
    pages = []
    for number, reference in enumerate(references, 1):
        page = extracted.get(number, {})
        hypothesis = normalize(page.get("text", ""))
        hypotheses.append(hypothesis)
        ocr_text, page_score = attempts.get(number, ("", None))
        pages.append({
            "page": number,
            "cer": jiwer.cer(reference, hypothesis),
            "ocr_selected": page.get("is_ocr", False),
            "ocr_score": page_score,
            "ocr_cer": jiwer.cer(reference, normalize(ocr_text)) if page_score is not None else None,
            "boxes": boxes.get(number, []),
        })

    fields_path = path.with_suffix(".fields.json")
    fields = json.loads(fields_path.read_text(encoding="utf-8-sig")) if fields_path.exists() else {}
    if not isinstance(fields, dict) or any(
        not isinstance(values, list) or any(not isinstance(value, str) or not normalize(value) for value in values)
        for values in fields.values()
    ):
        raise ValueError(f"{fields_path.name}: expected field groups with lists of nonempty strings")
    expected_fields = [normalize(value) for values in fields.values() for value in values]
    field_hits = sum(any(field in page for page in hypotheses) for field in expected_fields)
    item = {
        "id": path.name,
        "input_sha256": hashlib.sha256(data).hexdigest(),
        "reference_sha256": hashlib.sha256(json.dumps([references, expected_fields]).encode()).hexdigest(),
        "page_count": page_count,
        "cer": jiwer.cer(references, hypotheses),
        "wer": jiwer.wer(references, hypotheses),
        "field_hits": field_hits,
        "field_count": len(expected_fields),
        "key_field_hit_rate": field_hits / len(expected_fields) if expected_fields else None,
        "seconds_per_page": elapsed / page_count,
        "process_peak_rss_mib": peak_rss_mib(),
        "ocr_score": score,
        "uncertain_spans": len(UNCERTAIN_SPAN.findall(text)),
        "pages": pages,
    }
    return item, references, hypotheses


def evaluate(gold_dir: Path, label: str) -> dict:
    from rag.extractor import RASTER_IMAGE_EXTENSIONS, _ocr_pil_image_with_score

    paths = sorted(
        path for path in gold_dir.iterdir()
        if path.is_file() and path.suffix.lower().lstrip(".") in RASTER_IMAGE_EXTENSIONS | {"pdf"}
    )
    if not paths:
        raise ValueError("Gold directory has no supported images or PDFs")
    if len({path.stem.casefold() for path in paths}) != len(paths):
        raise ValueError("Gold documents must have unique stems to identify their transcripts")

    with Image.new("RGB", (640, 240), "white") as warmup:
        ImageDraw.Draw(warmup).text((20, 30), "Document OCR warm-up", fill="black", font_size=48)
        _ocr_pil_image_with_score(warmup)

    items, references, hypotheses = [], [], []
    for path in paths:
        item, item_references, item_hypotheses = evaluate_item(path)
        items.append(item)
        references.extend(item_references)
        hypotheses.extend(item_hypotheses)

    fields = sum(item["field_count"] for item in items)
    histogram = [0] * 10
    for item in items:
        for page in item["pages"]:
            for box in page["boxes"]:
                histogram[min(int(box["score"] * 10), 9)] += 1
    return {
        "label": label,
        "engine_version": version("rapidocr-onnxruntime"),
        "items": items,
        "box_score_histogram": {f"{index / 10:.1f}": count for index, count in enumerate(histogram)},
        "summary": {
            "page_count": len(references),
            "cer": jiwer.cer(references, hypotheses),
            "wer": jiwer.wer(references, hypotheses),
            "key_field_hit_rate": sum(item["field_hits"] for item in items) / fields if fields else None,
            "median_seconds_per_page": median(item["seconds_per_page"] for item in items),
            "process_peak_rss_mib": peak_rss_mib(),
            "mean_ocr_score": sum(item["ocr_score"] for item in items) / len(items),
            "uncertain_spans": sum(item["uncertain_spans"] for item in items),
        },
    }


def print_summary(report: dict, baseline: dict | None = None) -> None:
    if baseline is None:
        print("| Metric | Value |\n|---|---:|")
    else:
        fingerprint_keys = ("id", "input_sha256", "reference_sha256")
        fingerprints = [
            sorted(tuple(item[key] for key in fingerprint_keys) for item in run["items"])
            for run in (baseline, report)
        ]
        if fingerprints[0] != fingerprints[1]:
            raise ValueError("Comparison requires the same documents, transcripts, and fields")
        print("| Metric | Baseline | Candidate | Delta |\n|---|---:|---:|---:|")

    for metric, value in report["summary"].items():
        formatted = "n/a" if value is None else f"{value:.6g}"
        if baseline is None:
            print(f"| {metric} | {formatted} |")
        else:
            previous = baseline["summary"][metric]
            previous_display = "n/a" if previous is None else f"{previous:.6g}"
            delta = "n/a" if previous is None or value is None else f"{value - previous:+.6g}"
            print(f"| {metric} | {previous_display} | {formatted} | {delta} |")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--gold-dir", type=Path, default=os.getenv("OCR_GOLD_DIR"))
    parser.add_argument("--label")
    parser.add_argument("--out", type=Path, default=Path("ocr_eval_results"))
    parser.add_argument("--compare", type=Path, nargs=2, metavar=("BASELINE", "CANDIDATE"))
    args = parser.parse_args()
    try:
        if args.compare:
            baseline, candidate = (json.loads(path.read_text(encoding="utf-8")) for path in args.compare)
            print_summary(candidate, baseline)
            return
        if args.gold_dir is None or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*", args.label or ""):
            parser.error("provide --gold-dir (or OCR_GOLD_DIR) and a filename-safe --label")
        report = evaluate(args.gold_dir, args.label)
        args.out.mkdir(parents=True, exist_ok=True)
        destination = args.out / f"{args.label}.json"
        destination.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        print_summary(report)
        print(f"Local report: {destination}")
    except (KeyError, OSError, ValueError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
