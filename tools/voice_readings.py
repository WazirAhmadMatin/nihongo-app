"""The voices read each kanji the way the app shows it.

Open JTalk guesses a kanji's reading (金 as きん or かね) before the voice speaks. Our sentences carry their furigana, so the guess is
compared with it, word by word, and replaced where the two differ. The rest of its work (pauses, melody) is kept.
"""
import re
import unicodedata
from difflib import SequenceMatcher

KANJI = re.compile(r"[\u4e00-\u9fff々〆ヶ]")
VOWEL = {v: row for v, row in zip("アイウエオ", (
    "アカサタナハマヤラワガザダバパァャヮ", "イキシチニヒミリギジヂビピィ", "ウクスツヌフムユルグズヅブプゥュヴ",
    "エケセテネヘメレゲゼデベペェ", "オコソトノホモヨロヲゴゾドボポォョ"))}
kata = lambda s: "".join(chr(ord(c) + 96) if "ぁ" <= c <= "ゖ" else c for c in s)
flat = lambda s: unicodedata.normalize("NFKC", s)


def sound(kana: str) -> str:
    """Two spellings of one sound become equal: コウ and コー, ヅ and ズ, は and わ, を and お."""
    out = ""
    for c in kata(kana).replace("’", "").translate(str.maketrans("ヲヅヂハヘ", "オズジワエ")):
        last = next((v for v, row in VOWEL.items() if out and out[-1] in row), "")
        out += last if c == "ー" or (c == "ウ" and last == "オ") or (c == "イ" and last == "エ") else c
    return out


def groups(nodes: list, segs: list):
    """The words of Open JTalk next to our segments, cut wherever both have a border: [(nodes from, to, our text, our kana)]"""
    ours, starts, at = "", {0: 0}, 0                      # starts: {place in our text: segment} where a cut is allowed
    pieces = []                                           # (text, kana): kanji with furigana whole, all else sign by sign
    for t, r, *_ in segs:
        pieces += [(flat(t), r)] if r else [(flat(c), flat(c)) for c in t]
    for i, (t, _) in enumerate(pieces):
        ours += t
        starts[len(ours)] = i + 1
    theirs, ends = "", {0: 0}
    for i, n in enumerate(nodes):
        theirs += flat(n["string"])
        ends[len(theirs)] = i + 1
    same = {}
    for m in SequenceMatcher(None, ours, theirs, autojunk=False).get_matching_blocks():
        same.update({m.a + k: m.b + k for k in range(m.size + 1)})
    a = b = 0
    for x in sorted(starts):
        if x and x in same and same[x] in ends and ends[same[x]] >= b and (ends[same[x]] > b or starts[x] > a):
            i, j = starts[x], ends[same[x]]
            yield b, j, "".join(t for t, _ in pieces[a:i]), "".join(r for _, r in pieces[a:i])
            a, b = i, j


def differ(nodes: list, segs: list) -> list:
    """[(from, to, text, our kana, their kana)] for the words read differently"""
    out = []
    for b, j, text, kana in groups(nodes, segs):
        said = "".join(n["pron"] for n in nodes[b:j])
        if KANJI.search(text) and not re.search(f"{KANJI.pattern}|[0-9]", kana) and sound(kana) != sound(said):
            out.append((b, j, text, kana, said))
    return out


def corrected(nodes: list, segs: list, frontend) -> list:
    """The words of Open JTalk with our readings. frontend: its own analysis, asked for the melody of a reading alone."""
    out, at = [], 0
    for b, j, text, kana, _ in differ(nodes, segs):
        out += nodes[at:b]
        alone = [n for n in frontend(kana) if n["mora_size"]]
        first = dict(nodes[b])
        size = sum(n["mora_size"] for n in alone)
        first.update(string="".join(n["string"] for n in nodes[b:j]), orig=text, read=kata(kana),
                     pron="".join(n["pron"] for n in alone), mora_size=size,
                     acc=alone[0]["acc"] if len(alone) == 1 else min(first["acc"], size))
        out.append(first)
        at = j
    return out + nodes[at:]
