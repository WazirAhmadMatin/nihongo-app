"""The app's Japanese font, made small: Klee One cut down to the characters of the grammar course's letters
(klee-a: one file instead of the 20 or more pieces Google Fonts splits it into) and of the other N5 and N4 grammar
pages (klee-b, only what klee-a lacks). Any other character still comes from Google Fonts (index.html).
Run it again after a change in data/grammar: a new character works without it, only slower.
Usage: python tools/build_app_fonts.py <folder with KleeOne-Regular.ttf and KleeOne-SemiBold.ttf>
Font: https://github.com/fontworks-fonts/Klee (SIL Open Font License 1.1, frontend/src/fonts/OFL.txt). Needs fonttools, brotli.
"""
import json, os, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))
import grammar

OUT = os.path.join(os.path.dirname(__file__), "..", "frontend", "src", "fonts")
JAPANESE = re.compile(r"[\u3000-\u30ff\u4e00-\u9fff\uff01-\uff5e]")
used = lambda content: set(JAPANESE.findall(json.dumps(content, ensure_ascii=False)))

letters = used(grammar.LETTERS) | {chr(c) for c in (*range(0x3041, 0x3097), *range(0x30A1, 0x30FD))}
ids = [i for L in grammar.LESSONS if L["level"] in ("N5", "N4") for i in L["points"]]
pages = used([[grammar.BY_ID[i], grammar.PRACTICE.get(i)] for i in ids])


def ranges(chars) -> str:
    """The characters as a CSS unicode-range"""
    out = []
    for c in sorted(map(ord, chars)):
        if out and c == out[-1][1] + 1:
            out[-1][1] = c
        else:
            out.append([c, c])
    return ",".join(f"U+{a:X}" + (f"-{b:X}" if b > a else "") for a, b in out)


css = ["/* Written by tools/build_app_fonts.py */"]
for name, chars in (("klee-a", letters), ("klee-b", pages - letters)):
    for style, weight in (("Regular", 400), ("SemiBold", 600)):
        font = TTFont(os.path.join(sys.argv[1], f"KleeOne-{style}.ttf"))
        chars = chars & {chr(c) for c in font.getBestCmap()}
        s = subset.Subsetter(subset.Options())
        s.populate(text="".join(chars))
        s.subset(font)
        font.flavor = "woff2"
        path = os.path.join(OUT, f"{name}-{weight}.woff2")
        font.save(path)
        print(os.path.basename(path), len(chars), "characters", os.path.getsize(path) // 1024, "kB")
        css.append(f"@font-face{{font-family:'Klee App';font-weight:{weight};font-display:swap;"
                   f"src:url('./{name}-{weight}.woff2') format('woff2');unicode-range:{ranges(chars)}}}")
with open(os.path.join(OUT, "klee.css"), "w", encoding="utf-8") as f:
    f.write("\n".join(css) + "\n")
