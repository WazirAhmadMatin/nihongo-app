"""Build the grammar lessons' practice: data/grammar/practice.txt → backend/data/grammar_practice.json.

A lesson whose points are all here goes in three short screens per point (frontend/src/grammar/Page.jsx): the rule
with one sentence, the examples (data/grammar/examples), one question on what a new sentence means. The others keep
the reading lesson.

Format, one block per point (ids from the level files):
    # G-N5-032
    rule-en: / rule-fa: one or two sentences
    map: a sentence in pieces, split with " | ", the grammar in pieces of its own
    map-en: / map-fa: its translation in order, each part with the number of its piece: 1 My father | 4 is | 3 a teacher.
    tag-en: / tag-fa: number and a word or two for each piece the translation has no word for
    ask: a new sentence to understand      ask-en: / ask-fa: right | wrong | wrong

In Japanese: 食[た]べ is furigana, {たい} the grammar, / where a line may break. All wording is ours.
Run: python3 tools/build_practice.py
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "data", "grammar", "practice.txt")
OUT = os.path.join(HERE, "..", "backend", "data", "grammar_practice.json")
KANJI = r"[\u4e00-\u9fff々]"
TOKEN = re.compile(rf"({KANJI}+)\[([ぁ-んー]+)\]|([{{}}/])|([^\[\]{{}}/])")


def line(src: str) -> list:
    """Phrases (a line breaks between them) of [text, furigana, 0 | 1 the grammar]"""
    phrases, mark, pos = [[]], 0, 0
    while pos < len(src):
        m = TOKEN.match(src, pos)
        if not m:
            raise ValueError(f"can't read {src[pos:]!r} in {src!r}")
        pos = m.end()
        kanji, furi, sign, char = m.groups()
        cur = phrases[-1]
        if kanji:
            cur.append([kanji, furi, mark])
        elif sign == "/":
            phrases.append([])
        elif sign:
            mark = int(sign == "{")
        elif re.match(KANJI, char):
            raise ValueError(f"no furigana for {char} in {src!r}")
        elif cur and not cur[-1][1] and cur[-1][2] == mark:
            cur[-1][0] += char
        else:
            cur.append([char, "", mark])
    return phrases


def parse(text: str) -> dict:
    out, s = {}, None
    for n, raw in enumerate(text.splitlines(), 1):
        raw = raw.strip()
        if not raw:
            continue
        if raw.startswith("# "):
            pid = raw[2:].strip()
            if pid in out:
                raise ValueError(f"line {n}: {pid} is there twice")
            s = out[pid] = {}
            continue
        key, _, val = raw.partition(": ")
        v = [x.strip() for x in val.split(" | ")]
        try:
            if key in ("rule-en", "rule-fa"):
                s[key.replace("-", "_")] = val
            elif key == "map":
                s["map"] = {"pieces": [line(x)[0] for x in v]}
            elif key in ("map-en", "map-fa", "tag-en", "tag-fa"):
                what, lang = key.split("-")
                parts = [x.split(" ", 1) for x in v]
                s["map"][{"map": "said", "tag": "tags"}[what] + "_" + lang] = [[int(k), text] for k, text in parts]
            elif key == "ask":
                s["ask"] = {"line": line(val)}
            elif key in ("ask-en", "ask-fa"):
                s["ask"][key[4:]] = v
            else:
                raise ValueError("unknown line")
        except ValueError as e:
            raise ValueError(f"line {n} ({key}): {e}") from None
    return out


def problems(points: dict) -> list:
    out = []
    for pid, s in points.items():
        bad = lambda msg: out.append(f"{pid}: {msg}")
        missing = [k for k in ("rule_en", "rule_fa", "map", "ask") if k not in s]
        if missing:
            bad(f"missing {missing}")
            continue
        if not any(m for piece in s["map"]["pieces"] for _, _, m in piece):
            bad("map: no piece is the grammar")
        for lang in ("en", "fa"):
            m = s["map"]
            nums = [k for x in ("said", "tags") for k, _ in m.get(f"{x}_{lang}", [])]
            if sorted(nums) != list(range(1, len(m["pieces"]) + 1)):
                bad(f"map: every piece needs its {lang} word or tag, once")
            if len(set(s["ask"].get(lang, []))) != 3:
                bad(f"ask needs 3 different {lang} answers")
    return out


def main():
    with open(SRC, encoding="utf-8") as f:
        points = parse(f.read())
    bad = problems(points)
    if bad:
        sys.exit("\n".join(bad))
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(points, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(len(points), "points")


if __name__ == "__main__":
    main()
