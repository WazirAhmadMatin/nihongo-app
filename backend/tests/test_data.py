"""The word list itself: catches broken data before it reaches users."""
import os
import re
from collections import Counter

from topics_fa import TOPICS_FA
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


# ---- English the user reads: word meanings, hints, sentences, kanji, kana, phrases, IT ----
_DATA = os.path.join(os.path.dirname(__file__), "..", "data")


def _json_english(path, keys=("en", "meaning", "when", "feeling", "title_en", "goal", "scene")):
    """Every English string in one of the app's JSON files (Persian and Japanese keys skipped)."""
    import json
    out = []

    def walk(node, where):
        if isinstance(node, dict):
            for k, v in node.items():
                if isinstance(v, str) and (k in keys or k.endswith("_en")):
                    out.append((f"{where}/{k}", v))
                else:
                    walk(v, f"{where}/{k}")
        elif isinstance(node, list):
            for i, v in enumerate(node):
                walk(v, f"{where}[{i}]")

    walk(json.load(open(os.path.join(_DATA, path), encoding="utf-8")), path)
    return out


def _all_english():
    texts = []
    for w in WORDS:
        for f in ("english", "hint", "example_en", "topic_en"):
            if w[f]:
                texts.append((f"{w['id']}.{f}", w[f]))
    for ch, k in _json_english_kanji().items():
        texts += [(f"kanji {ch}.kw", k["kw"]), (f"kanji {ch}.story", k.get("story") or "")]
    for f in ("kana.json", "phrases.json", "it_japanese.json"):
        texts += _json_english(f)
    return [(where, s) for where, s in texts if s and not re.search(r"[؀-ۿ]", s)]


def _json_english_kanji():
    import json
    return json.load(open(os.path.join(_DATA, "kanji_learn.json"), encoding="utf-8"))["kanji"]


# A few words the scanned book got wrong once, and British spellings next to American ones.
_MISSPELT = re.compile(
    r"\b(stationary\b(?! bike)|splitting image|time table|tooth paste|cancelation|humour|instalment"
    r"|enrol(ment)?\b|fulfil\b|pretence|travelling|adaption|its about|an test|put on make up)",
    re.I)


def test_english_punctuation_and_spacing():
    # Brackets and quotes come in pairs, nothing empty, no stray or doubled spaces and marks.
    bad = []
    for where, s in _all_english():
        if (s.count("(") != s.count(")") or s.count("[") != s.count("]")
                or s.count('"') % 2 or s.count("“") != s.count("”")
                or re.search(r"\(\s*\)|\(\s|\s\)|\(\(|\)\)", s)
                or s != s.strip() or re.search(r"\S  +\S", s)
                or re.search(r"[A-Za-z] [,.;:!?](\s|$)", s)
                or re.search(r",,|,\.|;;|\.\.\.\.", s)
                or _MISSPELT.search(s)
                or re.search(r"\ban [bcdfgjklmnpqrstvwxz][a-z]", s)):
            bad.append((where, s))
    assert not bad, bad[:10]


def test_meanings_read_cleanly():
    # Scan junk in front ("aa feed", "Gall place name", "0 building"), the same sense twice
    # ("kiss, kiss"), digits where Japanese was misread ("casual form of 6 5"), curly apostrophes.
    bad = []
    for w in WORDS:
        m = w["english"]
        items = re.split(r", |; ", m)
        if (re.match(r"(aa|am|az|wal|Gall|Gill|Ld|or x|\d) [a-z]", m) and not re.match(r"\d+ (o'clock|minutes)", m)
                or len(items) != len(set(items))
                or re.search(r"\(casual form of [\d ]+\)|, ng$|’|‘", m)
                or re.search(r"\btoo~", m)):
            bad.append((w["id"], m))
    assert not bad, bad[:10]


def test_hints_add_something():
    # The small note under a meaning ("polite", "casual") must not repeat the meaning
    # or belong to another sense of the same word ("enter [take a bath]").
    bad = []
    for w in WORDS:
        h, m = w["hint"].lower().strip(), w["english"].lower()
        if h and (h in m or h in ("take a bath", "make a call", "mail, hand in", "take medicine")
                  and not any(p in m for p in ("bath", "call", "mail", "medicine"))):
            bad.append((w["id"], m, h))
    assert not bad, bad[:10]


def _kana_only(s):
    return all("ぁ" <= ch <= "ゟ" or "゠" <= ch <= "ヿ" for ch in s)


def test_japanese_words_are_spelled_right():
    # Typos once slipped in from the scan: うるささい, バターー, ロコミ (口コミ), 傷者 (障がい者).
    bad = []
    for w in WORDS:
        word, target = w["kanji"], w["example_target"] or ""
        reading = w.get("reading") or word
        plain = re.sub(r"[〜~①②③④]|\(.*?\)", "", word)
        if re.search(r"ーー|(.)\1\1", plain):
            bad.append((w["id"], word, "doubled"))
        for p, r in zip(plain.split("／"), re.sub(r"[〜~]|\(.*?\)", "", reading).split("／")):
            p = p[:-1] if p.endswith("な") and not r.endswith("な") else p
            full = re.sub(r"[()]", "", re.sub(r"[〜~①②③④]", "", word.split("／")[0])) if "／" not in word else p
            if _kana_only(p) and r not in (p, full, full[:-1] if full.endswith("な") else full):
                bad.append((w["id"], word, reading))
        # the word in the example sentence should be this word (allowing for conjugation)
        stems = [s[:1] for s in plain.split("／") if s] + [re.sub(r"[〜~]|\(.*?\)", "", reading)[:2]]
        ok = {"N5-0556", "N5-0785", "N4-0307", "N4-0943"}   # ひ→日, する→して, 空く→すいて, 〜の通り→通り
        if target and w["id"] not in ok and not any(s and s in target for s in stems):
            bad.append((w["id"], word, target))
    assert not bad, bad[:10]


def test_every_topic_has_a_persian_name():
    missing = {w["topic_ja"] for w in WORDS if w["topic_ja"] and not w["topic_fa"]}
    assert not missing, missing
    assert set(TOPICS_FA) == {w["topic_ja"] for w in WORDS if w["topic_ja"]}
