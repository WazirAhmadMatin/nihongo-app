"""
Rōmaji for the N5 example sentences (the app can show it under the Japanese for beginners).
Writes backend/data/example_romaji.json: {word_id: {"pre", "target", "post"}}: the sentence split
around the example word, so a fill-in-the-blank question can show it without giving the answer.
Needs: pip install fugashi unidic-lite.  Run after changing the vocabulary:  python tools/build_romaji.py
"""
import json, os, re, sys

import fugashi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "backend"))
import vocab  # noqa: E402
from romaji import to_romaji  # noqa: E402

tagger = fugashi.Tagger()
PARTICLE = {"は": "wa", "へ": "e", "を": "o"}
FIXED = {"日本": "nihon", "日本語": "nihongo", "日本人": "nihonjin"}
COPULA = {"です", "だ", "でしょう", "でし"}
PUNCT = {"、": ",", "。": ".", "？": "?", "！": "!", "「": "\"", "」": "\"", "・": " ", "…": "…", "〜": "~"}


def tokens(text: str) -> list[tuple[int, int, str, bool]]:
    """(start, end, rōmaji, glue to the word before) for each word of the sentence."""
    out, pos, prev, sokuon = [], 0, None, False
    for t in tagger(text):
        i = text.find(t.surface, pos)
        start, end = i, i + len(t.surface)
        pos = end
        f, sfc = t.feature, t.surface
        if f.pos1 == "補助記号" or all(ch in PUNCT for ch in sfc):
            out.append((start, end, "".join(PUNCT.get(ch, "") for ch in sfc), True)); prev = t; continue
        if f.pos1 == "助詞" and sfc in PARTICLE:
            r = PARTICLE[sfc]
        elif sfc in FIXED:
            r = FIXED[sfc]
        elif sfc.isascii():
            r = sfc
        else:
            kana = f.kana or ""
            small = kana.endswith(("ッ", "っ"))              # 洗っ|て: the small tsu doubles the next sound
            r = to_romaji(kana[:-1] if small else kana) or to_romaji(sfc) or sfc
            if sokuon and r[:1].isalpha() and r[:1] not in "aiueo":
                r = ("t" if r.startswith("ch") else r[0]) + r
            sokuon = small
        num = lambda x: x.feature.pos2 == "数詞" or x.surface.isdigit()
        glue = prev is not None and (
            (f.pos1 == "助動詞" and (sfc not in COPULA or prev.feature.pos1 == "助動詞")) or f.pos1 == "接尾辞"
            or r == "n" or (num(prev) and num(t)) or (f.pos1 == "助詞" and f.pos2 == "接続助詞" and sfc in ("て", "で"))
            or prev.feature.pos1 == "接頭辞" or (prev.surface.isdigit() and f.pos1 == "名詞"))
        out.append((start, end, r, glue))
        prev = t
    return out


def join(toks) -> str:
    s = ""
    for _, _, r, glue in toks:
        s += r if (glue or not s) else " " + r
    return re.sub(r"\s+", " ", s).strip()


def cap(s: str) -> str:
    return s[:1].upper() + s[1:]


def main():
    out = {}
    for w in vocab.WORDS:
        if w["level"] != "N5" or not w["example_jp"]:
            continue
        jp, tg = w["example_jp"], w["example_target"]
        toks = tokens(jp)
        i = jp.find(tg) if tg else -1
        j = i + len(tg)
        cuts = {t[0] for t in toks} | {len(jp)}
        if i < 0 or i not in cuts or j not in cuts:          # the word isn't whole words: split the text instead
            parts = (jp[:i], tg, jp[j:]) if i >= 0 else (jp, "", "")
            pre, mid, post = (join(tokens(x)) if x else "" for x in parts)
        else:
            pre = join([t for t in toks if t[1] <= i])
            mid = join([t for t in toks if t[0] >= i and t[1] <= j])
            post = join([t for t in toks if t[0] >= j])
        if pre:
            pre = cap(pre)
        else:
            mid = cap(mid)
        caps = lambda x: re.sub(r"([.?!] )([a-z])", lambda m: m.group(1) + m.group(2).upper(), x)
        out[w["id"]] = {"pre": caps(pre), "target": mid, "post": caps(post)}
    with open(os.path.join(ROOT, "backend", "data", "example_romaji.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(len(out), "sentences")


if __name__ == "__main__":
    main()
