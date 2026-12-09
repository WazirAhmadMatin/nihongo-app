"""
JLPT-style reading traps: the same kanji read another real way.
外来 is がいらい, so offer げらい (外 is also げ) or がいく (来 is also く(る)).

Kanji readings come from KANJIDIC (data/kanji_readings.json, made by tools/build_kanji.py).
A word is lined up with its reading kanji by kanji (住居 → 住=じゅう, 居=きょ), allowing
the sound changes that happen inside words (学校 がっ, 日本 ぽん); then one kanji's
reading is swapped for another of its readings. A swap that gives another correct
reading of the word (上手: うわて is also right) is never offered.

alt_readings(word, reading) → [(wrong reading, kanji, reading used, right reading of that kanji)]
"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
try:
    _DATA = json.load(open(os.path.join(HERE, "data", "kanji_readings.json"), encoding="utf-8"))
except OSError:
    _DATA = {"kanji": {}, "words": {}}
K, ALSO = _DATA["kanji"], _DATA["words"]

KANJI = re.compile(r"[㐀-鿿々]")
HIRA = lambda s: "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)
VOICE = str.maketrans("かきくけこさしすせそたちつてとはひふへほ", "がぎぐげござじずぜぞだぢづでどばびぶべぼ")
HALF = str.maketrans("はひふへほ", "ぱぴぷぺぽ")


def _clean(s):
    return re.sub(r"[〜~（）()]", "", re.split(r"[／/]", s or "")[0]).strip()


def _sounds(r):
    """a reading as it can sound inside a word: 学 がく → がっ, 本 ほん → ぼん / ぽん"""
    out = {r}
    if r:
        for x in (r[0].translate(VOICE) + r[1:], r[0].translate(HALF) + r[1:]):
            out.add(x)
        if len(r) > 1 and r[-1] in "つちくき":
            out |= {r[:-1] + "っ", r[0].translate(VOICE) + r[1:-1] + "っ"}
    return out


def readings_of(ch):
    d = K.get(ch) or {}
    on = list(d.get("on", []))
    kun = [stem for stem, _ in d.get("kun", []) if stem]
    return on, list(dict.fromkeys(kun))


def split(word, reading):
    """[(char, its reading, the dictionary reading it comes from or None for kana)], or None"""
    w, r = _clean(word), HIRA(_clean(reading))
    if not w or not r or not KANJI.search(w):
        return None
    best = []

    def go(i, j, acc):
        if best and len(best) > 1:
            return
        if i == len(w):
            if j == len(r):
                best.append(list(acc))
            return
        ch = w[i]
        if not KANJI.match(ch):
            if r.startswith(HIRA(ch), j):
                go(i + 1, j + 1, acc + [(ch, HIRA(ch), None)])
            return
        if ch == "々" and acc:                         # 人々: the kanji again, voiced
            prev = acc[-1][2] or acc[-1][1]
            cands = [(s, prev) for s in _sounds(prev)]
        else:
            on, kun = readings_of(ch)
            cands = [(s, base) for base in on + kun for s in _sounds(base)]
        for s, base in sorted(set(cands), key=lambda c: (c[0] != c[1], -len(c[0]))):
            if s and r.startswith(s, j):
                go(i + 1, j + len(s), acc + [(ch, s, base)])

    go(0, 0, [])
    return best[0] if len(best) == 1 else (best[0] if best else None)


def alt_readings(word, reading, limit=6):
    parts = split(word, reading)
    if not parts:
        return []
    w, right = _clean(word), HIRA(_clean(reading))
    valid = set(ALSO.get(w, [])) | {right}
    kanji_pos = [i for i, p in enumerate(parts) if p[2] is not None]
    compound = len(kanji_pos) > 1
    out, seen = [], set(valid)
    for i in kanji_pos:
        ch, used, base = parts[i]
        on, kun = readings_of(ch)
        # in compounds the usual trap is another 音読み (生活: しょうかつ), then a 訓読み (なまかつ);
        # with okurigana, another 訓読み first
        pool = (on + kun) if compound else kun
        for alt in pool:
            if alt == base or alt in _sounds(base) or not alt or alt[0] in "ぢづ":
                continue
            text = "".join(a if j != i else alt for j, (_, a, _) in enumerate(parts))
            if text in seen or abs(len(text) - len(right)) > 2:
                continue
            seen.add(text)
            out.append((text, ch, alt, used))
    # vary which kanji gets swapped, shorter (more plausible) first
    out.sort(key=lambda x: abs(len(x[0]) - len(right)))
    return out[:limit]
