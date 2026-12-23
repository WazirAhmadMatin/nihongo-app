"""Build the grammar cases: data/grammar/cases/<level>.txt → backend/data/grammar_cases.json.

From N3 up many patterns look alike. A level is one mystery there: a lesson compares its points in pairs and gives one
clue of the case (frontend/src/grammar/Compare.jsx, Case.jsx). Lessons that are not here keep the reading lesson.
All wording is ours.

Format:
    title: / about: English | Persian
    who: 店長[てんちょう] | English | Persian            a suspect
    # N3-01
    note: the clue in a few words, for the board
    jp: / en: / fa: the whole clue, every point of the lesson in it, written as in the letters (tools/build_letters.py)
    pair: 6 5                                            two or three points of the lesson (by number) that look alike
    6 see: Japanese | English | Persian                  the sentence to compare. 食[た]べ is furigana, {たい} the grammar,
    6 tip: English | Persian                             what the pattern tells you      / where a line may break
    6 try: Japanese | English | Persian                  a sentence to fill in
    6 why: English | Persian                             why it is this one
    6 at: English | Persian                              (optional) where the sentence is said
Run after tools/build_grammar.py: python3 tools/build_cases.py
"""
import glob
import json
import os
import re
import sqlite3
import sys

from build_letters import DATA, KANJI, segments
from build_practice import line

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "grammar", "cases")
two = lambda v: dict(zip(("en", "fa"), v.split(" | "), strict=True))


def sentence(v: str) -> dict:
    jp, en, fa = v.split(" | ")
    phrases = line(jp)
    return {"line": phrases, "jp": "".join(t for p in phrases for t, _, _ in p), "en": en, "fa": fa}


def parse(text: str, points: dict) -> dict:
    out = {"who": [], "lessons": {}}
    L = pair = None
    for n, raw in enumerate(text.splitlines(), 1):
        if not raw.strip():
            continue
        try:
            if raw.startswith("# "):
                ids = points[raw[2:].strip()]
                L = out["lessons"][raw[2:].strip()] = {"pairs": []}
                continue
            key, val = raw.split(": ", 1)
            if key == "look":
                out[key] = val
            elif key in ("title", "about"):
                out[key] = two(val)
            elif key == "who":
                jp, en, fa = val.split(" | ")
                out["who"].append({"segs": line(jp)[0], "en": en, "fa": fa})
            elif key == "note":
                L["note"] = [s for p in line(val) for s in p]
            elif key == "jp":
                L["segs"] = segments(val, ids)
            elif key in ("en", "fa"):
                L[key] = val
            elif key == "pair":
                pair = [{"id": ids[int(k) - 1]} for k in val.split()]
                L["pairs"].append(pair)
            else:
                k, what = key.split(" ")
                x = next(x for x in pair if x["id"] == ids[int(k) - 1])
                x[what] = {"see": sentence, "try": sentence, "tip": two, "why": two, "at": two}[what](val)
        except (ValueError, KeyError, StopIteration, TypeError) as e:
            raise ValueError(f"line {n}: {e!r}") from None
    return out


marked = lambda x: "".join(s[0] for ph in x["line"] for s in ph if s[2])          # the pattern in a sentence


def problems(case: dict, points: dict) -> list:
    out = []
    for lid, L in case["lessons"].items():
        ids = points[lid]
        if {s[2] for s in L["segs"]} - {""} != set(ids):
            out.append(f"{lid}: a point is missing in the clue")
        if [s for s in L["segs"] if re.search(KANJI, s[0]) and not s[1]]:
            out.append(f"{lid}: kanji without furigana in the clue")
        if sorted(x["id"] for p in L["pairs"] for x in p) != sorted(ids):
            out.append(f"{lid}: every point belongs in one pair")
        for x in (x for p in L["pairs"] for x in p):
            if not {"see", "tip", "try", "why"} <= set(x):
                out.append(f"{x['id']}: needs see, tip, try and why")
            elif any(not any(s[2] for ph in x[k]["line"] for s in ph) for k in ("see", "try")):
                out.append(f"{x['id']}: the grammar is not marked")
            elif marked(x["see"]) != marked(x["try"]):
                out.append(f"{x['id']}: the buttons show {marked(x['see'])}, the sentence takes {marked(x['try'])}")
            for k in ("see", "try"):
                long = [ph for ph in x.get(k, {"line": []})["line"] if sum(len(s[0]) for s in ph) > 11]
                if long:                                            # a phrase never breaks, and a small phone has room for 11
                    out.append(f"{x['id']}: put a / in {''.join(s[0] for s in long[0])} ({k})")
                if [s for ph in x.get(k, {"line": []})["line"] for s in ph if re.search(KANJI, s[0]) and not s[1]]:
                    out.append(f"{x['id']}: kanji without furigana in {k}")
    return out


def main():
    points = {}
    with sqlite3.connect(os.path.join(DATA, "grammar.sqlite")) as c:
        for pid, lesson in c.execute("SELECT id, lesson_id FROM points ORDER BY rowid"):
            points.setdefault(lesson, []).append(pid)
    out, bad = {}, []
    for path in sorted(glob.glob(os.path.join(SRC, "*.txt"))):
        level = os.path.basename(path)[:-4]
        with open(path, encoding="utf-8") as f:
            out[level] = parse(f.read(), points)
        bad += problems(out[level], points)
    if bad:
        sys.exit("\n".join(bad))
    with open(os.path.join(DATA, "grammar_cases.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print({lv: len(x["lessons"]) for lv, x in out.items()})


if __name__ == "__main__":
    main()
