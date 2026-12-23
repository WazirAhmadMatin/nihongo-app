"""Build the grammar letters: data/grammar/letters/<level>.txt → backend/data/grammar_letters.json.

A level's lesson list is shown as one letter that fills in as lessons are finished (frontend/src/grammar/Letter.jsx).
It has one part per lesson, and every point of the lesson is in its part at least once. A level without a file keeps
the plain list. All wording is ours.

Format:
    title: English | Persian
    about: English | Persian, who writes and how the letter works, shown under the title
    # N5-01
    the part in Japanese: 学生[がくせい] is furigana, {じゃありません:2} the grammar of the lesson's second point.
        Grammar with furigana: {方:2}[かた]
    en: / fa: its translation
Run: python3 tools/build_letters.py
"""
import glob
import json
import os
import re
import sqlite3
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "data", "grammar", "letters")
DATA = os.path.join(HERE, "..", "backend", "data")
KANJI = r"[\u4e00-\u9fff々]"
TOKEN = re.compile(rf"\{{([^{{}}:]+):(\d+)\}}(?:\[([ぁ-んー]+)\])?|({KANJI}+)\[([ぁ-んー]+)\]|([^\[\]{{}}])")


def segments(text: str, points: list) -> list:
    """[[text, furigana, point id or ""], …]. ValueError: the line can't be read."""
    out, at = [], 0
    for m in TOKEN.finditer(text):
        if m.start() != at:
            raise ValueError(f"can't read {text[at:m.start()]!r}")
        at = m.end()
        mark, n, mark_kana, kanji, kana, char = m.groups()
        if mark:
            # furigana belongs to the kanji the mark ends with: {た箱:1}[はこ]
            cut = len(mark) - len(re.search(rf"{KANJI}*$", mark).group()) if mark_kana else 0
            if cut:
                out.append([mark[:cut], "", points[int(n) - 1]])
            out.append([mark[cut:], mark_kana or "", points[int(n) - 1]])
        elif kanji:
            out.append([kanji, kana, ""])
        elif out and out[-1][1:] == ["", ""]:
            out[-1][0] += char
        else:
            out.append([char, "", ""])
    if at != len(text):
        raise ValueError(f"can't read {text[at:]!r}")
    return out


def main():
    with sqlite3.connect(os.path.join(DATA, "grammar.sqlite")) as c:
        points = {}
        for pid, lesson in c.execute("SELECT id, lesson_id FROM points ORDER BY rowid"):
            points.setdefault(lesson, []).append(pid)
    out, bad = {}, []
    for path in sorted(glob.glob(os.path.join(SRC, "*.txt"))):
        level = os.path.basename(path)[:-4]
        with open(path, encoding="utf-8") as f:
            head, *blocks = re.split(r"^# ", f.read(), flags=re.M)
        title, about = head.strip().split("\n")
        en, fa = title.removeprefix("title: ").split(" | ")
        about_en, about_fa = about.removeprefix("about: ").split(" | ")
        parts = {}
        for block in blocks:
            lesson, jp, en_, fa_ = block.strip().split("\n")
            ids = points[lesson]
            segs = segments(jp, ids)
            missing = [i for i in ids if i not in {s[2] for s in segs}]
            bare = [s[0] for s in segs if re.search(KANJI, s[0]) and not s[1]]
            if missing or bare or not en_.startswith("en: ") or not fa_.startswith("fa: "):
                bad.append(f"{lesson}: not in the text {missing}, no furigana {bare}, or no en:/fa: line")
            parts[lesson] = {"segs": segs, "en": en_[4:], "fa": fa_[4:]}
        lessons = [x for x in points if x.startswith(level + "-")]
        if list(parts) != lessons:
            bad.append(f"{level}: the parts are not its lessons, in order: {set(lessons) ^ set(parts)}")
        out[level] = {"title_en": en, "title_fa": fa, "about_en": about_en, "about_fa": about_fa, "parts": parts}
    if bad:
        sys.exit("\n".join(bad))
    with open(os.path.join(DATA, "grammar_letters.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print({lv: len(x["parts"]) for lv, x in out.items()})


if __name__ == "__main__":
    main()
