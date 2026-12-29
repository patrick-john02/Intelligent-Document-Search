"""Near-duplicate scoring on synthetic text."""

import random

import pytest

from rag.dedup import default_duplicate_detector

WORDS = (
    "records office travel order leave budget provincial approved employee division payment voucher "
    "signed accounting request submitted meeting notice board school the of and to for in shall be "
    "this memorandum treasurer engineer health governor salary period service certificate"
).split()


def _text(seed: int, length: int) -> list[str]:
    rng = random.Random(seed)
    return [rng.choice(WORDS) for _ in range(length)]


@pytest.mark.parametrize("length", [30, 60, 150, 300])
def test_one_changed_word_is_always_a_near_duplicate(length):
    # difflib's autojunk used to score some of these pairs close to 0, depending on the letters.
    for seed in range(12):
        words = _text(seed, length)
        edited = [*words]
        edited[length // 2] = "budgets"
        report = default_duplicate_detector.compare_documents(" ".join(words), " ".join(edited))
        assert report.token_sort_ratio > 0.95, (seed, report)
        assert report.token_set_ratio > 0.95, (seed, report)
        assert report.is_near_duplicate, (seed, report)


def test_unrelated_text_is_not_a_near_duplicate():
    report = default_duplicate_detector.compare_documents(
        " ".join(_text(1, 150)), " ".join(f"unrelated{i}" for i in range(150))
    )
    assert not report.is_near_duplicate
    assert report.token_sort_ratio == 0.0
