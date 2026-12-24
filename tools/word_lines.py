"""What is said in the clips of the words (backend/data/audio) and of the channel's phrases (backend/data/phrase_audio), with furigana.

The word list has no furigana for its examples, so it is worked out here (fugashi, unidic-lite): the word of the entry is read as the
entry says, the rest as the dictionary says, and what the dictionary gets wrong is in data/voices/readings.tsv.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "backend")]
import channel_posts as cp                                              # noqa: E402
import vocab                                                            # noqa: E402
from it_furigana import align, around, ruby                             # noqa: E402
from voice_cast import clean, parts                                     # noqa: E402

KANJI = re.compile(r"[㐀-鿿々〆ヶ]")
CHANGES = ("来る", "来")                                                # its reading changes with the ending: left to the dictionary


DIGITS = dict(zip("一二三四五六七八九", ("いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう")))
COUNTERS = dict(zip("回個点本周杯泊戦匹分敗発票歩品足日", "かい こ てん ほん しゅう はい はく せん ひき ふん はい はつ ひょう ほ ひん そく か".split()))
HARD = dict(zip("はひふへほ", "ぱぴぷぺぽ"))
SOFT = dict(zip("はひふへほそ", "ばびぶべぼぞ"))


def number(s: str) -> str:
    """二十 before a counter is にじゅっ, 一本 いっぽん, 三匹 さんびき (one to ninety-nine)"""
    m = re.fullmatch("(?:([二三四五六七八九]?)(十))?([一二三四五六七八九]?)(.?)", s)
    ten, one, unit = m[2] and DIGITS.get(m[1], "") + "じゅう", m[3], COUNTERS.get(m[4], "")
    if s in ("二日", "三日"):
        return {"二日": "ふつか", "三日": "みっか"}[s]
    small = one in "一八" if one else bool(ten)                         # いっ, はっ, じゅっ; a number alone stands before such a counter
    said = (ten[:-1] + "っ") if ten and not one else (ten or "") + (DIGITS[one][:-1] + "っ" if small else DIGITS[one])
    if unit[:1] in HARD:
        unit = (HARD[unit[0]] if small or one == "三" and m[4] in "敗泊票歩品分発" or one + m[4] == "四分" else SOFT[unit[0]] if one == "三" else unit[0]) + unit[1:]
    return said + (SOFT["そ"] + unit[1:] if one == "三" and m[4] == "足" else unit)


def _rules() -> list:
    """data/voices/readings.tsv: a pattern with one group, and the reading of the group (#: a number, read by number())"""
    with open(os.path.join(HERE, "..", "data", "voices", "readings.tsv"), encoding="utf-8") as f:
        rows = [ln.rstrip("\n").split("\t") for ln in f if ln.strip() and not ln.startswith("#")]
    return [(re.compile(p), number if r == "#" else r) for p, r, *_ in rows]


RULES = _rules()


SPELLED = {"五〇三": "五まる三", "二〇二〇年": "二千二十年", "N3": "エヌ三", "ATM": "エーティーエム", "SNS": "エスエヌエス", "Wi-Fi": "ワイファイ", "IT": "アイティー", "IC": "アイシー",
           "AI": "エーアイ", "CM": "シーエム", "SE": "エスイー", "JR": "ジェイアール", "OK": "オーケー", "Tシャツ": "ティーシャツ", "eスポ": "イースポ",
           "Uターン": "ユーターン", "AとB": "エーとビー", "xの": "エックスの", "〜": ""}


def digits(m: re.Match) -> str:
    """35 is written 三十五: a voice reads it the same, and its reading can be checked"""
    n = int(m[0])
    ones = "零一二三四五六七八九"
    return m[0] if n > 99 else ones[n] if n < 10 else (ones[n // 10] if n > 19 else "") + "十" + (ones[n % 10] if n % 10 else "")


def furigana(text: str, word: str = "", reading: str = "", target: str = "") -> list:
    """[[text, reading]]. word, reading, target: the entry's word, and how it is written in this sentence"""
    for a, b in SPELLED.items():                                        # a voice is told how letters sound
        text, target = text.replace(a, b), target.replace(a, b)
    text, target = (re.sub("[0-9０-９]+", digits, s) for s in (text, target))
    segs = [s[:2] for s in ruby(text, {}, RULES)]
    known = align(word, reading) if KANJI.search(word) and reading and not word.endswith(CHANGES) else []
    if all(r or not KANJI.search(t) for t, r in known):
        while known and not known[-1][1]:                               # the ending may change, the kanji before it don't
            known.pop()
        stem = "".join(t for t, _ in known)
        at = text.find(target) if target else -1
        at = at if at >= 0 and target.startswith(stem) else text.find(stem) if target and stem in target else -1
        for t, r in known if at >= 0 else ():
            if r:
                segs = _put(segs, at, at + len(t), r)
            at += len(t)
    return segs


def _put(segs: list, a: int, b: int, reading: str) -> list:
    """The segments with this reading over the signs a to b; left as they are when a reading reaches over the border"""
    out, pos, done = [], 0, False
    for t, r in segs:
        x, y = pos, pos + len(t)
        pos = y
        if y <= a or x >= b:
            out.append([t, r])
            continue
        if r and (x < a or y > b):
            return segs
        if x < a:
            out.append([t[:a - x], ""])
        if not done:
            out.append(["".join(s for s, _ in segs)[a:b], reading])
            done = True
        if y > b:
            out.append([t[b - x:], ""])
    return out


def breaths(segs: list) -> list:
    """Cut after the signs where a voice may breathe"""
    return [[t, r] for text, r in segs for t in ([text] if r else re.split("(?<=[、。！？])", text)) if t]


def entry(w: dict) -> tuple:
    """An entry's word and its whole reading: the list writes 好きな (すき) and お盆 (ぼん)"""
    term, reading = clean(w["kanji"]), clean(w["reading"])
    if KANJI.search(term) and reading:
        if term[-1] == "な" and reading[-1] != "な":
            term = term[:-1]
        if term[0] == "お" and reading[0] != "お":
            reading = "お" + reading
    return term, reading


def word_lines() -> dict:
    """{word id: ([the word, its example's parts in order: (role or "", segments)], pause between the parts)}"""
    out = {}
    for w in vocab.WORDS:
        if w.get("custom") or not w.get("example_jp"):
            continue
        term, reading = entry(w)
        lines, gap = parts(w["example_jp"])
        alone = align(term, reading) if KANJI.search(term) else [(term, "")] if re.fullmatch("[ぁ-ヶー、・？！ ]+", term) else [(reading, "")]
        if not term or (KANJI.search(term) and not reading):
            continue
        said = furigana(w["example_jp"], term, reading, w["example_target"] or "")
        cut, text, at = [], "".join(t for t, _ in said), 0
        for t, role in lines:                                       # the same readings, for each speaker's part
            a = text.find(t, at)
            at = a + len(t) if a >= 0 else at
            cut.append(("" if role == "main" else role, breaths(_slice(said, a, at) if a >= 0 else furigana(t, term, reading, w["example_target"] or ""))))
        out[w["id"]] = [("", [*map(list, alone), ["。", ""]]), *cut], gap
    return out


def _slice(segs: list, a: int, b: int) -> list:
    out, pos = [], 0
    for t, r in segs:
        x, y = pos, pos + len(t)
        pos = y
        if y > a and x < b:
            piece = t[max(0, a - x):b - x]
            out.append([piece, r if piece == t else ""])
    return out


def phrase_lines() -> dict:
    """{phrase id: ([the phrase, the lines of its dialogue: (role, segments)], pause between the lines)}"""
    out = {}
    for p in cp.phrases():
        phrase, reading = (re.sub("（.*?）", "", s or "").strip("〜 ") for s in (p["phrase"], p["reading"]))
        phrase, reading = (re.sub(r"[〜…]*\s*/\s*[〜…]*|(?<=[^、。])[〜…]+(?=.)", "、", s) for s in (phrase, reading))
        out[p["id"]] = [("main", breaths(furigana(phrase, phrase, reading, phrase)) + ([] if phrase[-1] in "。！？" else [["。", ""]])),
                        *((d["who"], breaths(furigana(d["jp"]))) for d in p["dialogue"])], 0.35
    return out


if __name__ == "__main__":                                              # what the voices are asked to read
    for clip, (lines, _) in (word_lines() | phrase_lines()).items():
        print(clip, " | ".join("".join(f"{t}[{r}]" if r else t for t, r in segs) for _, segs in lines), sep="\t")
