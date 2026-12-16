"""The word list itself: catches broken data before it reaches users."""
from collections import Counter

from vocab import WORDS, LEVELS


def test_levels_and_counts():
    counts = Counter(w["level"] for w in WORDS)
    assert set(counts) == set(LEVELS)
    assert sum(counts.values()) >= 9205


def test_ids_unique():
    dupes = [i for i, n in Counter(w["id"] for w in WORDS).items() if n > 1]
    assert not dupes, dupes[:10]


def test_every_word_has_a_meaning():
    # (kana-only words like はじめまして leave the reading empty on purpose)
    bad = [w["id"] for w in WORDS if not (w["kanji"] and w["english"])]
    assert not bad, bad[:10]


def test_every_word_has_a_fill_in_the_blank_sentence():
    missing = [w["id"] for w in WORDS if not (w["example_jp"] and w["example_target"] and w["example_en"])]
    assert not missing, f"{len(missing)} words without a sentence, e.g. {missing[:10]}"


def test_blank_does_not_give_the_answer_away():
    bad = [w["id"] for w in WORDS if w["example_jp"] and w["example_jp"].count(w["example_target"]) != 1]
    assert not bad, f"answer missing or shown twice: {bad[:10]}"


def test_no_repeated_sentences_within_a_level():
    seen, dupes = {}, []
    for w in WORDS:
        key = (w["level"], w["example_jp"])
        if w["example_jp"] and key in seen:
            dupes.append((seen[key], w["id"]))
        seen[key] = w["id"]
    assert not dupes, dupes[:10]


def test_every_word_has_a_persian_meaning():
    missing = [w["id"] for w in WORDS if not w["persian"].strip()]
    assert not missing, f"{len(missing)} words without Persian, e.g. {missing[:10]}"


def test_persian_is_in_persian_script():
    import re
    latin = re.compile(r"[A-Za-z]")
    allowed = {"PIN"}                       # kept as-is, like the English term
    bad = [w["id"] for w in WORDS
           if not re.search(r"[؀-ۿ]", w["persian"])
           or any(m not in allowed for m in latin.findall(w["persian"]) and re.findall(r"[A-Za-z]+", w["persian"]))]
    assert not bad, bad[:10]


def test_every_example_sentence_has_a_persian_translation():
    import re
    missing = [w["id"] for w in WORDS if not w["example_fa"].strip()]
    assert not missing, f"{len(missing)} sentences without Persian, e.g. {missing[:10]}"
    not_persian = [w["id"] for w in WORDS if not re.search(r"[؀-ۿ]", w["example_fa"])]
    assert not not_persian, not_persian[:10]


def test_meanings_have_no_scan_leftovers():
    # The English came from a scanned book: stray letters ("t crowd"), cut-off brackets ("(your")
    # and junk where Japanese was misread ("casual form of HY ALA CYNE") once slipped through.
    import re
    bad = []
    for w in WORDS:
        m = w["english"] or ""
        if (re.match(r"[b-zB-HJ-Z] ", m) or re.match(r"a (oil|whole)\b", m)
                or m.count("(") != m.count(")") or m.count('"') % 2
                or re.search(r"\s,|\.\.\s\.|formof|\b[A-Z]{2,}\d|\b\d+[A-Z]", m)
                or re.search(r"\b(ofice|Iuggage|Jaunch)\b", m)):
            bad.append((w["id"], m))
    assert not bad, bad[:10]
