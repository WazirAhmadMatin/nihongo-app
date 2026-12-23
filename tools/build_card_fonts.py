"""Fonts for the channel's picture cards (backend/postcard.py) and the mistakes PDF (backend/mistakes.py), made small:
Klee One cut down to the characters the word list uses (SemiBold: every JIS X 0208 character, because the PDF
also prints words learners typed themselves), Fredoka (latin) as a plain TTF.
Vazirmatn-Regular.ttf and Vazirmatn-Bold.ttf are copied as they are from the npm package "vazirmatn".
Usage: python tools/build_card_fonts.py <KleeOne-SemiBold.ttf> <KleeOne-Regular.ttf> <fredoka-latin-wght-normal.woff2>
"""
import os, sys
from fontTools.ttLib import TTFont
from fontTools import subset

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))
import vocab

OUT = os.path.join(os.path.dirname(__file__), "..", "backend", "data", "fonts")
chars = set("".join(chr(c) for c in range(0x20, 0x7F)))
chars |= {chr(c) for c in range(0x3000, 0x30FF)} | {chr(c) for c in range(0xFF01, 0xFF5F)}
for w in vocab.WORDS:
    for k in ("kanji", "reading", "example_jp"):
        chars |= set(w.get(k) or "")
jis = {ch for a in (*range(0x81, 0xA0), *range(0xE0, 0xEB)) for b in range(0x40, 0xFD)
       for ch in bytes((a, b)).decode("shift_jis", "ignore")}
for src, name, chars in ((sys.argv[1], "KleeOne-SemiBold.ttf", chars | jis), (sys.argv[2], "KleeOne-Regular.ttf", chars)):
    text = "".join(sorted(chars))
    opts = subset.Options(); opts.layout_features = ["*"]; opts.name_IDs = ["*"]
    f = TTFont(src); s = subset.Subsetter(opts); s.populate(text=text); s.subset(f)
    f.save(os.path.join(OUT, name))
f = TTFont(sys.argv[3]); f.flavor = None; f.save(os.path.join(OUT, "Fredoka.ttf"))
for n in os.listdir(OUT):
    print(n, os.path.getsize(os.path.join(OUT, n)) // 1024, "KB")
