"""The app's Japanese font (Klee One, a textbook-style 教科書体 face), cut into small files that the app serves itself.
Google Fonts' own cut follows how common a character is on the web, so a screen of ours needed up to 25 files, a list
of 59 kB and two more servers. Ours follows how the app teaches: one file with the kana, then the kanji in the order
learners meet them (N5 words, the grammar letters, N4 …), SIZE to a file. A phone fetches only the files a screen needs.
Covered: every character of the app's content and JIS level 1; a rarer one shows in the phone's own font.
Run it again only when new content brings kanji outside of that (it says how many it covers).
Usage: python tools/build_app_fonts.py <folder with KleeOne-Regular.ttf, KleeOne-SemiBold.ttf and ShipporiMincho-SemiBold.ttf>
Fonts: https://github.com/fontworks-fonts/Klee and https://github.com/fontdasu/ShipporiMincho (both SIL Open Font License 1.1,
frontend/src/fonts/OFL.txt). Needs fonttools, brotli.
"""
import glob, json, os, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.join(os.path.dirname(__file__), "..")
sys.path.insert(0, os.path.join(ROOT, "backend"))
import grammar, vocab

OUT = os.path.join(ROOT, "frontend", "src", "fonts")
SIZE = 80
KANJI = re.compile(r"[\u3400-\u9fff\uf900-\ufaff]")
kanji = lambda content: KANJI.findall(json.dumps(content, ensure_ascii=False))

words = lambda level, key: [w.get(key) for w in vocab.WORDS if w["level"] == level]
content = [json.load(open(f, encoding="utf-8")) for f in sorted(glob.glob(os.path.join(ROOT, "backend", "data", "*.json")))]
jis1 = "".join(bytes((a, b)).decode("shift_jis", "ignore") for a in range(0x88, 0x99) for b in range(0x40, 0xFD))
in_order = [words("N5", "kanji"), grammar.LETTERS, words("N5", "example_jp"), words("N4", "kanji"), words("N4", "example_jp"),
            *(words(lv, "kanji") for lv in ("N3", "N2", "N1")), [vocab.WORDS, grammar.BY_ID, content], jis1]
order = list(dict.fromkeys(c for part in in_order for c in kanji(part)))
used = set(json.dumps([vocab.WORDS, grammar.BY_ID, content], ensure_ascii=False)) | {chr(c) for c in range(0xFF01, 0xFF5F)}
kana = {chr(c) for c in (*range(0x20, 0x7F), *range(0x3041, 0x3097), *range(0x30A1, 0x30FD))} | set("　、。「」『』々〜！？（）：…・“”‘’–—")


def ranges(chars) -> str:
    """The characters as a CSS unicode-range"""
    out = []
    for c in sorted(map(ord, chars)):
        if out and c == out[-1][1] + 1:
            out[-1][1] = c
        else:
            out.append([c, c])
    return ",".join(f"U+{a:X}" + (f"-{b:X}" if b > a else "") for a, b in out)


def cut(source: str, chars, file: str, features=()) -> int:
    """Only these characters of the font, as fonts/<file>.woff2. Returns its size."""
    font = TTFont(source)
    s = subset.Subsetter(subset.Options(hinting=False, layout_features=["kern", "liga", "ccmp", "mark", "mkmk", *features]))
    s.populate(text="".join(chars))
    s.subset(font)
    font.flavor = "woff2"
    path = os.path.join(OUT, file + ".woff2")
    font.save(path)
    return os.path.getsize(path)


def rule(family: str, weight: int, file: str, chars) -> str:
    return (f"@font-face{{font-family:'{family}';font-weight:{weight};font-display:swap;"
            f"src:url('./{file}.woff2') format('woff2');unicode-range:{ranges(chars)}}}")


for old in glob.glob(os.path.join(OUT, "*.woff2")):
    os.remove(old)
total, css = 0, {"kana": [], "kanji": [], "novel": []}
for style, weight in (("Regular", 400), ("SemiBold", 600)):
    source = os.path.join(sys.argv[1], f"KleeOne-{style}.ttf")
    has = {chr(c) for c in TTFont(source).getBestCmap()}
    known = [c for c in order if c in has]
    signs = {c for c in used & has if not KANJI.match(c)} - kana     # arrows, circled numbers, wide letters …
    files = [("kana", kana & has), ("signs", signs)] + [(f"{n // SIZE + 1:02}", set(known[n:n + SIZE])) for n in range(0, len(known), SIZE)]
    for name, chars in files:
        total += cut(source, chars, f"klee-{name}-{weight}")
        css["kana" if name == "kana" else "kanji"].append(rule("Klee App", weight, f"klee-{name}-{weight}", chars))
    print(weight, len(known), "kanji of", len(order), "in", len(files) - 2, "files")

# The N1 lessons are pages of a novel (grammar/Novel.jsx), in a book's typeface: kana, the kanji of the story, then those of its lessons
source = os.path.join(sys.argv[1], "ShipporiMincho-SemiBold.ttf")
has, story = {chr(c) for c in TTFont(source).getBestCmap()}, grammar.CASES["N1"]
in_story = set(kanji([[L["segs"], L["note"]] for L in story["lessons"].values()] + story["who"])) & has
in_lessons = set(kanji([story, [p for p in grammar.BY_ID.values() if p["level"] == "N1"]])) & has - in_story
for name, chars in (("kana", kana & has), ("story", in_story), ("lessons", in_lessons)):
    total += cut(source, chars, f"mincho-{name}", ("vert", "vrt2"))      # the shapes of 、。「」ー from top to bottom
    css["novel"].append(rule("Novel", 600, f"mincho-{name}", chars))
for name, rules in css.items():
    with open(os.path.join(OUT, f"{name}.css"), "w", encoding="utf-8") as f:
        f.write("/* Written by tools/build_app_fonts.py */\n" + "\n".join(rules) + "\n")
print(total // 1024, "kB in all")
