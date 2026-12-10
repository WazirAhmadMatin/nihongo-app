"""Kanji facts for the channel's kanji cards: backend/data/kanji.json, only the kanji in the N5/N4 words.
Source: kanji-data (github.com/davidluzgouveia/kanji-data, MIT), built from KANJIDIC (EDRDG, CC BY-SA 4.0).
Usage: python tools/build_kanji.py <path to kanji-data/kanji.json>
"""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))
import vocab

src = json.load(open(sys.argv[1], encoding="utf-8"))
need = {c for w in vocab.WORDS if w["level"] in ("N5", "N4") for c in w["kanji"] if "一" <= c <= "鿿"}
out = {}
for k in sorted(need):
    e = src.get(k)
    if not e:
        continue
    clean = lambda xs: [x for x in (xs or []) if not x.startswith(("!", "^"))]
    meanings = [m for m in (e.get("wk_meanings") and clean(e["wk_meanings"]) or e.get("meanings") or [])
                if "radical" not in m.lower()][:3]
    out[k] = {"m": meanings, "on": (e.get("readings_on") or [])[:3], "kun": (e.get("readings_kun") or [])[:3],
              "s": e.get("strokes"), "n": e.get("jlpt_new")}
path = os.path.join(os.path.dirname(__file__), "..", "backend", "data", "kanji.json")
json.dump(out, open(path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(out), "kanji", os.path.getsize(path) // 1024, "KB")
