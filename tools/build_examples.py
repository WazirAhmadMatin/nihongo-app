"""Build the grammar examples: data/grammar/examples/N?.txt → backend/data/grammar_examples.json.

Every point gets at least 8 examples, from easy to hard: sentences from outside sources first, then the two of our
own in the level file, and more of our own only where the sources have too few good ones.

Format, one block per point (ids from the level files), one sentence per line in any order:
    # G-N5-032
    sentence | English | Persian | source
A source is "tatoeba 1234 author, translator" (CC BY 2.0 FR: they must be named; the English is Tatoeba's, the
Persian ours), "aozora 作者「作品」 | EN | FA" (out of copyright) or "own" (written by us, and shown as such).
In Japanese: 食[た]べ is furigana, {たい} the grammar.

A sentence's place comes from its length and its kanji (`hardness`); each point's list is cut in three:
easy, medium, hard. Run after tools/build_grammar.py: python3 tools/build_examples.py
"""
import glob
import json
import os
import re
import sqlite3
import sys

from build_practice import line

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
SRC = os.path.join(ROOT, "data", "grammar", "examples")
OUT = os.path.join(ROOT, "backend", "data", "grammar_examples.json")
LEAST = 8


def source(name: str, en: str = "", fa: str = "") -> dict:
    site, _, rest = name.partition(" ")
    if site == "tatoeba":
        n, _, author = rest.partition(" ")
        if not n.isdigit() or not author:
            raise ValueError("a Tatoeba source is: tatoeba number author")
        return {"site": site, "id": int(n), "author": author}
    if site == "aozora" and rest and en and fa:
        return {"site": site, "jp": rest, "en": en, "fa": fa}
    raise ValueError(f"unknown source {name!r}")


def kanji_cost() -> dict:
    """How much one kanji adds to a sentence: nothing at N5, more the later it is learned"""
    cost = {"N5": 0, "N4": .7, "N3": 1.6, "N2": 2.6, "N1": 3.6}
    with open(os.path.join(ROOT, "data", "kanji", "content.tsv"), encoding="utf-8") as f:
        rows = [x.split("\t") for x in f.read().splitlines()[1:]]
    return {r[0]: cost.get(r[1], 3.6) for r in rows}


def hardness(jp: str, cost: dict) -> float:
    return round(len(jp) * .35 + sum(cost.get(c, 3.6) for c in jp if re.match("[\u4e00-\u9fff]", c)), 2)


def parse(text: str) -> dict:
    out, now = {}, None
    for n, raw in enumerate(text.splitlines(), 1):
        if not raw.strip():
            continue
        if raw.startswith("# "):
            pid = raw[2:].strip()
            if pid in out:
                raise ValueError(f"line {n}: {pid} is there twice")
            now = out[pid] = []
            continue
        try:
            jp, en, fa, *src = [x.strip() for x in raw.split(" | ")]
            segs = [seg for phrase in line(jp) for seg in phrase]
            if not any(m == 1 for _, _, m in segs):
                raise ValueError("the grammar is not marked")
            if not en or not re.search("[\u0600-\u06ff]", fa):
                raise ValueError("needs its English and its Persian")
            now.append({"segs": segs, "jp": "".join(t for t, _, _ in segs), "en": en, "fa": fa,
                        "source": {"site": "own"} if src == ["own"] else source(*src)})
        except ValueError as e:
            raise ValueError(f"line {n}: {e}") from None
    return out


def build() -> dict:
    db = sqlite3.connect(os.path.join(ROOT, "backend", "data", "grammar.sqlite"))
    ours = {}
    for pid, segs, jp, en, fa in db.execute("SELECT point_id, segs, jp, en, fa FROM examples ORDER BY point_id, ord"):
        ours.setdefault(pid, []).append({"segs": json.loads(segs), "jp": jp, "en": en, "fa": fa, "source": {"site": "own"}})
    db.close()
    cost, out = kanji_cost(), {}
    for path in sorted(glob.glob(os.path.join(SRC, "N?.txt")), reverse=True):
        with open(path, encoding="utf-8") as f:
            points = parse(f.read())
        for pid, xs in points.items():
            xs = sorted(xs + ours[pid], key=lambda x: hardness(x["jp"], cost))
            if len(xs) < LEAST or len({x["jp"] for x in xs}) != len(xs):
                raise ValueError(f"{pid}: {len(xs)} examples, needs {LEAST} different ones")
            out[pid] = [{**x, "step": i * 3 // len(xs)} for i, x in enumerate(xs)]
    return out


def main():
    try:
        out = build()
    except ValueError as e:
        sys.exit(str(e))
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(len(out), "points,", sum(map(len, out.values())), "examples")


if __name__ == "__main__":
    main()
