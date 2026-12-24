"""Who says what in a spoken clip (shared by the voice builders).

The main voice reads everything. In a conversation (「…」「…」) the speakers take turns:
main, man, second woman. Words quoted from a man go to the man, from a woman to the
second woman. A man talking about himself (僕, 俺) is the man.
"""
import json
import os
import re

TALK = ("main", "man", "woman2")
MALE = re.compile(r"父|お父さん|兄|お兄さん|弟|祖父|おじいさん|おじさん|彼(?!女)|男の人|男性|息子|夫|主人|僕|ぼく|俺|おれ")
FEMALE = re.compile(r"母|お母さん|ママ|姉|お姉さん|妹|祖母|おばあさん|おばさん|彼女|女の人|女性|娘|妻")
DIALOGUE = re.compile(r"(?:「[^」]*」\s*){2,}")


def parts(sentence: str) -> tuple[list[tuple[str, str]], float]:
    """[(text, role)] and the pause between parts, in seconds."""
    s = sentence.strip()
    if DIALOGUE.fullmatch(s):
        lines = re.findall(r"「([^」]*)」", s)
        return [(t, TALK[i % len(TALK)]) for i, t in enumerate(lines)], 0.35
    if "「" in s:
        outside = re.sub(r"「[^」]*」", "", s)
        who = "man" if MALE.search(outside) else "woman2" if FEMALE.search(outside) else "main"
        out = []
        for chunk in re.split(r"(「[^」]*」)", s):
            if not chunk.strip():
                continue
            role = who if chunk.startswith("「") else "main"
            text = chunk[1:-1] if role != "main" else chunk
            if out and out[-1][1] == role:               # one voice: one breath, so the melody flows
                out[-1] = (out[-1][0] + text, role)
            else:
                out.append((text, role))
        return out, 0.12
    if re.search(r"僕|ぼく|俺|おれ", s):
        return [(s, "man")], 0
    return [(s, "main")], 0


def clean(s: str) -> str:
    """A word list reading, ready to be said: the first form, no brackets or tildes."""
    return re.sub(r"[()（）〜~…]", "", (s or "").split("／")[0]).strip()


def it_lines() -> dict:
    """{clip: (the speaker, or "" for a word, an example or a phrase; its segments with furigana)} of the IT course (frontend/public/it_audio)"""
    d = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "backend", "data", "it_japanese.json"), encoding="utf-8"))
    say = lambda t: re.sub("[〇○]+", "なになに", t).replace("％", "パーセント")
    segs = lambda parts: [[t, r] for text, r, *_ in parts for t in ([say(text)] if r else re.split("(?<=[、。！？])", say(text))) if t]     # cut where a voice may breathe
    out = {}
    for v in d["vocab"]:
        term = re.sub("（.*?）", "", v["term"]).strip("〜")
        out[v["id"]] = "", [[term, clean(v["reading"]) if re.search("[一-龥々]", term) else ""], ["。", ""]]
        out[v["id"] + "-x"] = "", segs(v["example_r"])
    for e in d["expressions"]:
        if "〜" not in e["phrase"].strip("〜"):
            out[e["id"]] = "", [[t.strip("〜"), r] for t, r in segs(e["phrase_r"]) if t.strip("〜")] + [["。", ""]]
    for x in d["expressions"] + d["missions"]:
        for i, ln in enumerate(x["dialogue"]):
            out[f"{x['id']}-{i}"] = ln["who"], segs(ln["jp_r"])
    return out
