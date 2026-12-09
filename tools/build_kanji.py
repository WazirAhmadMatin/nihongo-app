"""
Export the on/kun readings of every kanji used in the vocabulary (KANJIDIC2, through
jamdict) to backend/data/kanji_readings.json, for the reading quiz's traps (readings.py).

Run after changing the vocabulary (needs: pip install jamdict jamdict-data):
    python tools/build_kanji.py
"""
import json, os, re, sqlite3

from jamdict import Jamdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.path.join(ROOT, "backend", "data", "jlpt_vocab.sqlite")
OUT = os.path.join(ROOT, "backend", "data", "kanji_readings.json")
hira = lambda s: "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)

con = sqlite3.connect(DB)
chars = sorted({c for (w,) in con.execute("SELECT word FROM vocab") for c in (w or "") if "㐀" <= c <= "鿿"})
jam = Jamdict()
out = {}
for ch in chars:
    res = jam.lookup(ch)
    on, kun = [], []
    for c in res.chars:
        if c.literal != ch:                     # the lookup also returns kanji of words containing ch
            continue
        for g in c.rm_groups:
            for r in g.readings:
                if r.r_type == "ja_on":
                    on.append(hira(r.value))
                elif r.r_type == "ja_kun":
                    v = r.value.strip("-")
                    stem, _, oku = v.partition(".")       # く.る → stem く, okurigana る
                    kun.append([stem, oku])
    if on or kun:
        out[ch] = {"on": list(dict.fromkeys(on)), "kun": [list(x) for x in dict.fromkeys(map(tuple, kun))]}
# words that have more than one correct reading (上手: じょうず and うわて): a trap must never be one
words = {}
for (w,) in con.execute("SELECT DISTINCT word FROM vocab"):
    w = re.sub(r"[〜~（）()]", "", re.split(r"[／/]", w or "")[0]).strip()
    if not w or not any("\u3400" <= c <= "\u9fff" for c in w):
        continue
    rs = {hira(k.text) for e in jam.lookup(w).entries if any(f.text == w for f in e.kanji_forms) for k in e.kana_forms}
    if len(rs) > 1:
        words[w] = sorted(rs)
out = {"kanji": out, "words": words}
json.dump(out, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))
print(len(out["kanji"]), "kanji,", len(out["words"]), "words with several readings →", OUT, os.path.getsize(OUT) // 1024, "KB")
