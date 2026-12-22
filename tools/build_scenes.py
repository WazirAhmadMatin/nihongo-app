"""Build the grammar lessons' manga scenes: data/grammar/scenes.txt → backend/data/grammar_scenes.json.

A point with a scene is played, not read: a page whose last line is empty, three examples to guess the
rule from, the rule, a question, then the learner builds the missing line, which ends the story. A lesson is
played when all its points have a scene; the others keep the reading lesson.

Format, one block per point (ids from the level files):
    # G-N5-032 | title EN | title FA
    kind: manga | news | chat | sign | old        (manga when left out)
    source: Japanese | English | Persian          (old: where the story is from)
    panel: background | who sprite frame side | bubble | English | Persian        (three of them)
    last: background who:sprite ... *prop | the line the learner builds | English | Persian
    pair: word | EN | FA | word with the grammar | EN | FA                        (three of them)
    guess-en: / guess-fa: right | wrong | wrong
    rule: before > after      rule-en: / rule-fa: one or two sentences
    form: one form of the grammar | English | Persian        (two to five of them)
    mistake: wrong | right | why, EN | why, FA
    build: the line's tiles, in order, split with " / "     also: another right order (optional)
    extra: a tile that doesn't belong | why, EN | why, FA
    end-en: / end-fa: the last word, under the finished page

The kinds: a manga page; Cat News, whose headline is missing; a chat, where the orange cat's answer is
missing; a manga that ends with a sign; an old story, whose last line is the famous one.
In Japanese: 食[た]べ is furigana, {たい} the grammar, ~ます~ struck out, / where a bubble may break.
Pages are drawn by frontend/src/grammar/Manga.jsx, backgrounds and props by grammar/art.jsx.
Run: python3 tools/build_scenes.py
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "data", "grammar", "scenes.txt")
OUT = os.path.join(HERE, "..", "backend", "data", "grammar_scenes.json")
KANJI = r"[\u4e00-\u9fff々]"
KINDS = ("manga", "news", "chat", "sign", "old")
TOKEN = re.compile(rf"({KANJI}+)\[([ぁ-んー]+)\]|([{{}}~/])|([^\[\]{{}}~/])")


def line(src: str) -> list:
    """Phrases (a bubble breaks between them) of [text, furigana, 0 | 1 the grammar | 2 struck out]"""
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


def parse(text: str) -> dict:
    out, s = {}, None
    for n, raw in enumerate(text.splitlines(), 1):
        raw = raw.strip()
        if not raw:
            continue
        if raw.startswith("# "):
            pid, en, fa = [x.strip() for x in raw[2:].split(" | ")]
            if pid in out:
                raise ValueError(f"line {n}: {pid} is there twice")
            s = out[pid] = {"title_en": en, "title_fa": fa, "kind": "manga", "panels": [], "pairs": [], "forms": [], "extra": [], "orders": []}
            continue
        key, _, val = raw.partition(": ")
        v = [x.strip() for x in val.split(" | ")]
        try:
            if key == "panel":
                bg, cast, jp, en, fa = v
                who, sprite, frame, side = cast.split()
                s["panels"].append({"bg": bg, "who": who, "sprite": sprite, "frame": int(frame), "side": side,
                                    "line": line(jp), "en": en, "fa": fa})
            elif key == "last":
                pic, jp, en, fa = v
                bg, *there = pic.split()
                s["last"] = {"bg": bg, "cats": [x.split(":") for x in there if x[0] != "*"],
                             "prop": next((x[1:] for x in there if x[0] == "*"), None), "line": line(jp), "en": en, "fa": fa}
            elif key == "kind":
                s["kind"] = val
            elif key == "source":
                jp, en, fa = v
                s["source"] = {"jp": jp, "en": en, "fa": fa}
            elif key == "form":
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
            elif key in ("rule-en", "rule-fa", "end-en", "end-fa"):
                s[key.replace("-", "_")] = val
            elif key == "build":
                s["tiles"] = tiles(val)
                s["orders"].insert(0, plain(s["tiles"]))
            elif key == "also":
                s["orders"].append(plain(tiles(val)))
            elif key == "extra":
                tile, en, fa = v
                s["extra"].append({"tile": line(tile)[0], "en": en, "fa": fa})
            else:
                raise ValueError("unknown line")
        except ValueError as e:
            raise ValueError(f"line {n} ({key}): {e}") from None
    return out


def problems(scenes: dict) -> list:
    out = []
    for pid, s in scenes.items():
        bad = lambda msg: out.append(f"{pid}: {msg}")
        missing = [k for k in ("last", "tiles", "rule", "guess_en", "guess_fa", "rule_en", "rule_fa", "mistake", "end_en", "end_fa") if k not in s]
        if missing:
            bad(f"missing {missing}")
            continue
        if len(s["panels"]) != 3 or len(s["pairs"]) != 3 or len(s["rule"]) != 2 or not s["extra"]:
            bad("needs 3 panels, 3 pairs, a rule with > and an extra tile")
        if s["kind"] not in KINDS or (s["kind"] == "old") != ("source" in s) or not 2 <= len(s["forms"]) <= 5:
            bad("needs a known kind, a source if it is an old story, and 2 to 5 forms")
        shown = [x["line"] for x in (*s["panels"], s["last"])] + [q[k]["line"] for q in s["pairs"] for k in ("from", "to")]
        if any(sum(m == 1 and (i == 0 or p[i - 1][2] != 1) for i, (_, _, m) in enumerate(p)) > 1 for x in shown for p in x):
            bad("a phrase can mark only one piece of grammar: break it with /")
        for k in ("guess_en", "guess_fa"):
            if len(s[k]) != 3 or len(set(s[k])) != 3:
                bad(f"{k} needs 3 different answers")
        if re.sub("[。！？、…]", "", plain(s["last"]["line"])) != s["orders"][0]:
            bad("the tiles don't make the last line")
        words = sorted(plain([t]) for t in s["tiles"])
        if len(set(words)) != len(words) or {plain([x["tile"]]) for x in s["extra"]} & set(words):
            bad("two tiles read the same")
    return out


def main():
    with open(SRC, encoding="utf-8") as f:
        scenes = parse(f.read())
    bad = problems(scenes)
    if bad:
        sys.exit("\n".join(bad))
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(scenes, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(len(scenes), "scenes")


if __name__ == "__main__":
    main()
