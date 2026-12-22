"""Build the grammar lessons' practice: data/grammar/practice.txt → backend/data/grammar_practice.json.

A point with practice is taught first: three pairs that show what it does, the rule with its forms, a common
mistake and examples (data/grammar/examples). Then it is asked: its meaning (guess-en / guess-fa), a question,
and a sentence to build from tiles.
A lesson is practised when all its points are here; the others keep the reading lesson.
When all its points also have a map, the lesson goes rule, sentences to read and hear, one question on the meaning.

Format, one block per point (ids from the level files):
    # G-N5-032
    pair: word | EN | FA | word with the grammar | EN | FA                        (three of them)
    guess-en: / guess-fa: right | wrong | wrong
    rule: before > after      rule-en: / rule-fa: one or two sentences
    form: one form of the grammar | English | Persian        (two to five of them)
    mistake: wrong | right | why, EN | why, FA
    build: a real sentence as tiles, split with " / " | English | Persian | source
    also: another right order (optional)
    extra: a tile that doesn't belong | why, EN | why, FA    (with a build line, at least one)
    map: a sentence in pieces, split with " | "              (optional: the sentence laid over the learner's language)
    map-en: / map-fa: its translation in order, each part with the number of its piece: 1 My father | 4 is | 3 a teacher.
    tag-en: / tag-fa: number and a word or two for each piece the translation has no word for
    ask: a new sentence to understand      ask-en: / ask-fa: right | wrong | wrong      (with a map)

A source is "tatoeba 1234 author" (CC BY 2.0 FR: the author must be named) or "aozora 作者「作品」 | EN | FA" (out
of copyright). The English of a Tatoeba sentence is its own translation there; the Persian is ours.
In Japanese: 食[た]べ is furigana, {たい} the grammar, ~ます~ struck out, / where a line may break.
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
TOKEN = re.compile(rf"({KANJI}+)\[([ぁ-んー]+)\]|([{{}}~/])|([^\[\]{{}}~/])")


def line(src: str) -> list:
    """Phrases (a line breaks between them) of [text, furigana, 0 | 1 the grammar | 2 struck out]"""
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
            mark = {"{": 1, "}": 0, "~": 0 if mark == 2 else 2}[sign]
        elif re.match(KANJI, char):
            raise ValueError(f"no furigana for {char} in {src!r}")
        elif cur and not cur[-1][1] and cur[-1][2] == mark:
            cur[-1][0] += char
        else:
            cur.append([char, "", mark])
    return phrases


def plain(phrases: list) -> str:
    return "".join(s for p in phrases for s, _, _ in p)


def tiles(src: str) -> list:
    return [line(t)[0] for t in src.split(" / ")]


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
            s = out[pid] = {"pairs": [], "forms": []}
            continue
        key, _, val = raw.partition(": ")
        v = [x.strip() for x in val.split(" | ")]
        try:
            if key == "form":
                jp, en, fa = v
                s["forms"].append({"line": line(jp), "en": en, "fa": fa})
            elif key == "mistake":
                wrong, right, en, fa = v
                s["mistake"] = {"wrong": line(wrong), "right": line(right), "en": en, "fa": fa}
            elif key == "pair":
                a, a_en, a_fa, b, b_en, b_fa = v
                s["pairs"].append({"from": {"line": line(a), "en": a_en, "fa": a_fa}, "to": {"line": line(b), "en": b_en, "fa": b_fa}})
            elif key in ("guess-en", "guess-fa"):
                s[key.replace("-", "_")] = v
            elif key == "rule":
                s["rule"] = [line(x.strip()) for x in val.split(" > ")]
            elif key in ("rule-en", "rule-fa"):
                s[key.replace("-", "_")] = val
            elif key == "build":
                jp, en, fa, *src = v
                s["build"] = {"tiles": tiles(jp), "extra": [], "en": en, "fa": fa, "source": source(*src)}
                s["build"]["orders"] = [plain(s["build"]["tiles"])]
            elif key == "also":
                s["build"]["orders"].append(plain(tiles(val)))
            elif key == "extra":
                tile, en, fa = v
                s["build"]["extra"].append({"tile": line(tile)[0], "en": en, "fa": fa})
            elif key == "map":
                s["map"] = {"pieces": tiles(val.replace(" | ", " / "))}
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
        missing = [k for k in ("rule", "guess_en", "guess_fa", "rule_en", "rule_fa", "mistake") if k not in s]
        if missing:
            bad(f"missing {missing}")
            continue
        if len(s["pairs"]) != 3 or len(s["rule"]) != 2 or not 2 <= len(s["forms"]) <= 5:
            bad("needs 3 pairs, a rule with > and 2 to 5 forms")
        shown = [q[k]["line"] for q in s["pairs"] for k in ("from", "to")]
        if any(sum(m == 1 and (i == 0 or p[i - 1][2] != 1) for i, (_, _, m) in enumerate(p)) > 1 for x in shown for p in x):
            bad("a phrase can mark only one piece of grammar: break it with /")
        for k in ("guess_en", "guess_fa"):
            if len(s[k]) != 3 or len(set(s[k])) != 3:
                bad(f"{k} needs 3 different answers")
        for lang in ("en", "fa") if "map" in s else ():
            m = s["map"]
            nums = [k for x in ("said", "tags") for k, _ in m.get(f"{x}_{lang}", [])]
            if sorted(nums) != list(range(1, len(m["pieces"]) + 1)):
                bad(f"map: every piece needs its {lang} word or tag, once")
            if len(set(s.get("ask", {}).get(lang, []))) != 3:
                bad(f"a point with a map needs an ask line with 3 different {lang} answers")
        if "build" in s:
            words = [plain([t]) for t in s["build"]["tiles"]]
            extra = {plain([x["tile"]]) for x in s["build"]["extra"]}
            if len(set(words)) != len(words) or not extra or extra & set(words):
                bad("needs an extra tile, and no two tiles may read the same")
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
