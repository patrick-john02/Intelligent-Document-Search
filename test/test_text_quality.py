import pytest

from rag.text_quality import assess_text_quality


@pytest.mark.parametrize(
    ("text", "is_scanned", "flagged"),
    [
        ("Plain text with a literal [bracket]", True, False),
        ("[?one] [?two]", True, False),
        ("[?one] | [?two] | [?three]", True, True),
        ("[?one] [?two] [?broken\nspan]", True, False),
        ("[?one] [?two] [?three]", False, False),
    ],
)
def test_uncertain_handwriting(text, is_scanned, flagged):
    reasons = assess_text_quality(text, is_scanned, ocr_score=1.0)
    assert ("uncertain_handwriting" in reasons) is flagged
    if not is_scanned:
        assert reasons == []
