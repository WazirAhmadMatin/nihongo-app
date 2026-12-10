"""Fonts for the channel's picture cards (backend/postcard.py), made small:
Klee One cut down to the characters the word list uses, Fredoka (latin) as a plain TTF.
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
text = "".join(sorted(chars))
for src, name in ((sys.argv[1], "KleeOne-SemiBold.ttf"), (sys.argv[2], "KleeOne-Regular.ttf")):
    opts = subset.Options(); opts.layout_features = ["*"]; opts.name_IDs = ["*"]
    f = TTFont(src); s = subset.Subsetter(opts); s.populate(text=text); s.subset(f)
    f.save(os.path.join(OUT, name))
f = TTFont(sys.argv[3]); f.flavor = None; f.save(os.path.join(OUT, "Fredoka.ttf"))
for n in os.listdir(OUT):
    print(n, os.path.getsize(os.path.join(OUT, n)) // 1024, "KB")
