"""Build backend/data/expressions.json: the Expressions section, from the phrases the channel posts.

The Japanese and English of every expression live in backend/data/phrases.json (one source for the
channel and the app). This adds what only the app needs:
  data/expressions/sets.txt      chapters and their short sets, in learning order
  data/expressions/persian.tsv   Persian: meaning, when to say it, the dialogue
  data/expressions/warnings.tsv  Persian of the warnings
  data/expressions/kansai.tsv    how people in Kansai (Osaka, Kyoto, Kobe) say it, with a note
  data/expressions/alike.txt     which expressions could replace each other (never two choices of one question)
and furigana for the phrase and its dialogue. Phrases with source "grammar" are patterns (〜ながら):
they belong to the grammar section and are not allowed here.

Run after editing any of these (needs: pip install fugashi unidic-lite):
    python3 tools/build_expressions.py
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from it_furigana import KANJI, align, hira, ruby   # noqa: E402

ROOT = os.path.join(HERE, "..")
SRC = os.path.join(ROOT, "data", "expressions")
OUT = os.path.join(ROOT, "backend", "data", "expressions.json")
# Parts of a line the dictionary reads in another way than people say them here
FIX = {"明日": "あした", "今日三回目": "きょうさんかいめ", "日本": "にほん", "私": "わたし", "安っ": "やすっ", "重そう": "おもそう",
       "洗濯物": "せんたくもの", "言うと": "いうと", "四十分": "よんじゅっぷん", "お金使い": "おかねつかい",
       "一個": "いっこ", "一本": "いっぽん", "一週間": "いっしゅうかん", "一か月": "いっかげつ", "一杯三百円": "いっぱいさんびゃくえん",
       "開いていない": "あいていない", "開かない": "あかない",
       **{f"{d}曜日": f"{r}ようび" for d, r in zip("月火水木金土日", ("げつ", "か", "すい", "もく", "きん", "ど", "にち"))}}
NANI = re.compile(r"[、そかをもにし買が]")      # 何 before these is なに (何を, 何か, 何に), else なん (何と, 何回)
PUNCTUATION = "、。？！〜…（）KY /"


def rows(name):
    with open(os.path.join(SRC, name), encoding="utf-8") as f:
        return [ln.rstrip("\n") for ln in f if ln.strip() and not ln.startswith("#")]


def line_ruby(text):
    """Furigana of a dialogue line; the parts in FIX get the reading given there."""
    for part, reading in FIX.items():
        if part in text:
            a, b = text.split(part, 1)
            mid = [list(x) for x in align(part, reading)]
            return (line_ruby(a) if a else []) + mid + (line_ruby(b) if b else [])
    segs = [list(x) for x in ruby(text)]
    for (s, r), (after, _) in zip(segs, segs[1:]):
        if s == "何" and NANI.match(after):
            segs[segs.index([s, r])] = [s, "なに"]
    return segs


def phrase_ruby(p):
    """Furigana of the phrase from its own reading (which has no punctuation)."""
    parts = re.findall(r"[㐀-鿿々]+|[^㐀-鿿々]+", p["phrase"])
    bare = lambda s: "".join(c for c in hira(s) if c not in PUNCTUATION)
    parts = [y for x in parts for y in re.findall(r"[A-Z][A-Za-z-]{3,}|(?:(?![A-Z][A-Za-z-]{3,}).)+", x)]      # Wi-Fi
    pat = "".join("(.+?)" if KANJI.match(x) or re.match(r"[A-Z][A-Za-z-]{3,}", x) else f"({re.escape(bare(x))})" for x in parts)
    m = re.fullmatch(pat, bare(p["reading"]))
    assert m, f"{p['id']}: the reading {p['reading']} does not fit {p['phrase']}"
    return [[x, r if KANJI.match(x) else ""] for x, r in zip(parts, m.groups())]


def gap(p):
    """The dialogue line that says the phrase, cut around it: a "what do they say?" question. None if no line does."""
    say = p["phrase"].strip("〜…！？")
    for n, ln in enumerate(p["dialogue"]):
        if len(say) > 1 and "〜" not in say and ln["jp"].count(say) == 1:
            before, after = ln["jp"].split(say)
            return {"line": n, "before": line_ruby(before) if before else [], "after": line_ruby(after) if after else []}
    return None


def main():
    phrases = {p["id"]: p for p in json.load(open(os.path.join(ROOT, "backend", "data", "phrases.json"), encoding="utf-8"))}
    persian = {c[0]: c[1:] for c in (ln.split("\t") for ln in rows("persian.tsv"))}
    warnings = dict(ln.split("\t") for ln in rows("warnings.tsv"))
    kansai = {c[0]: c[1:] for c in (ln.split("\t") for ln in rows("kansai.tsv"))}
    assert set(kansai) <= set(persian), f"unknown id in kansai.tsv: {sorted(set(kansai) - set(persian))}"
    alike = {}
    for ln in rows("alike.txt"):
        group = {f"P-{n}" for n in ln.split()}
        assert group <= set(persian), f"unknown id in alike.txt: {sorted(group - set(persian))}"
        for i in group:
            alike.setdefault(i, set()).update(group - {i})
    chapters, items, set_ids = [], {}, set()
    for ln in rows("sets.txt"):
        first, *rest = [x.strip() for x in ln.split("|")]
        if first.startswith("chapter "):
            glyph, en, fa = rest
            chapters.append({"id": first.split()[1], "glyph": glyph, "title": {"en": en, "fa": fa}, "sets": []})
            continue
        en, fa, ids = rest
        ids = [f"P-{n}" for n in ids.split()]
        assert first not in set_ids, f"set id used twice: {first}"
        set_ids.add(first)
        for i in ids:
            p = phrases[i]
            assert i not in items, f"{i} is in two sets"
            assert p["source"] != "grammar", f"{i} is a grammar pattern"
            meaning, when, dialogue = persian[i]
            lines = dialogue.split(" | ")
            assert len(lines) == len(p["dialogue"]), f"{i}: {len(lines)} Persian lines for {len(p['dialogue'])}"
            items[i] = {"set": first, "ruby": phrase_ruby(p), "lines_ruby": [line_ruby(x["jp"]) for x in p["dialogue"]],
                        "gap": gap(p), "alike": sorted(alike.get(i, ())),
                        "fa": {"meaning": meaning, "when": when, "lines": lines,
                               "warning": warnings[p["warning"]] if p["warning"] else None}}
            if i in kansai:
                said, en_note, fa_note = kansai[i]
                items[i]["kansai"] = {"ruby": line_ruby(said), "en": en_note, "fa": fa_note}
        chapters[-1]["sets"].append({"id": first, "title": {"en": en, "fa": fa}, "ids": ids})
    with open(OUT, "w", encoding="utf-8") as f:
        f.write('{"chapters":' + json.dumps(chapters, ensure_ascii=False, separators=(",", ":")) + ',\n"items":{\n')
        f.write(",\n".join(f'"{i}":' + json.dumps(x, ensure_ascii=False, separators=(",", ":")) for i, x in items.items()))
        f.write("\n}}\n")
    print(len(chapters), "chapters,", len(set_ids), "sets,", len(items), "expressions")


if __name__ == "__main__":
    main()
