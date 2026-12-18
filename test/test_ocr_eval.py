import json

from PIL import Image

from rag import extractor
from scripts.ocr_eval import evaluate_item, normalize


def test_normalize_removes_only_extraction_markup():
    text = "## Page 1 [Scanned Page]\r\n[?Straße] | [notes]\n## Page 2\nSecond page"
    assert normalize(text) == "strasse [notes] second page"


def test_evaluate_preserves_blank_pdf_page_and_prefilter_box_scores(tmp_path, monkeypatch):
    path = tmp_path / "sample.pdf"
    with Image.new("RGB", (240, 180), "white") as image:
        image.save(path, save_all=True, append_images=[image, image])
    path.with_suffix(".txt").write_text("First\f\fLast", encoding="utf-8")
    path.with_suffix(".fields.json").write_text(json.dumps({"names": ["Last"]}), encoding="utf-8")

    box = [[0, 0], [30, 0], [30, 10], [0, 10]]
    outputs = iter(([[box, "First", 0.9]], [[box, "noise", 0.1]], [[box, "Last", 0.6]]))
    monkeypatch.setattr(extractor, "ocr_engine", lambda _image: (next(outputs), None))

    item, references, hypotheses = evaluate_item(path)

    assert references == hypotheses == ["first", "", "last"]
    assert item["ocr_score"] == 0.75
    assert item["cer"] == item["wer"] == 0
    assert item["key_field_hit_rate"] == 1
    assert item["uncertain_spans"] == 1
    assert item["pages"][1]["boxes"] == [{"score": 0.1, "recognized_text": "noise"}]
    assert not item["pages"][1]["ocr_selected"]
    assert item["pages"][2]["ocr_score"] == 0.6
