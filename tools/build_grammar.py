"""Build the grammar database: data/grammar/*.txt + books.tsv → backend/data/grammar.sqlite (read-only in the app).

    books       the books a topic list was checked against (never their wording)
    lessons     a few points that belong together, in study order, per level
    points      one grammar point: pattern, how it connects, meaning and note in English and Persian
    point_books which books cover a point
    examples    our own example sentences; the grammar is marked inside the sentence
    questions   our own fill-in questions: the right answer and three wrong ones
    links       points worth comparing

To add a book: add a row to books.tsv, add its id to the `books:` line of points we already have, and
write the missing points at the end of a lesson (or as a new lesson) in the level's file. Ids are for
ever: learners' review cards point at them, so never reuse or renumber one.

Format of a level file (N4.txt):
    == N4-01 | lesson title EN | lesson title FA          (+ " | extra": beyond the core course, shown with a dot)
    # G-N4-001 | 〜ている
    books: sm-n4               form: how it connects          (books: - when none of ours lists it)
    en: / fa: meaning          note-en: / note-fa: explanation
    ex: 日本語の{文}。 | English | Persian          {…} is the grammar, hidden on review cards
    q: 日本語の{right / wrong / wrong / wrong}。 | English | Persian
    see: G-N4-002, G-N4-003    (optional)

The English words inside a pattern or a form (V-dictionary, plain form, (purpose)…) are turned into
Persian with terms.tsv; the build stops when one is missing there.

Furigana needs: pip install fugashi unidic-lite. Run: python3 tools/build_grammar.py
"""
import glob
import json
import os
import re
import sqlite3
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "data", "grammar")
OUT = os.path.join(HERE, "..", "backend", "data", "grammar.sqlite")
NBSP = "\u00a0"
LEVELS = ["N5", "N4", "N3", "N2", "N1"]
ONE = ("books", "form", "en", "fa", "note-en", "note-fa", "see")
SCHEMA = """
CREATE TABLE books (id TEXT PRIMARY KEY, level TEXT NOT NULL, title TEXT NOT NULL);
CREATE TABLE lessons (id TEXT PRIMARY KEY, level TEXT NOT NULL, ord INTEGER NOT NULL, title_en TEXT NOT NULL, title_fa TEXT NOT NULL,
    extra INTEGER NOT NULL);
CREATE TABLE points (id TEXT PRIMARY KEY, lesson_id TEXT NOT NULL REFERENCES lessons(id), level TEXT NOT NULL,
    ord INTEGER NOT NULL, pattern TEXT NOT NULL, pattern_fa TEXT NOT NULL,
    form TEXT NOT NULL, form_fa TEXT NOT NULL, meaning_en TEXT NOT NULL, meaning_fa TEXT NOT NULL,
    note_en TEXT NOT NULL, note_fa TEXT NOT NULL);
CREATE TABLE point_books (point_id TEXT NOT NULL REFERENCES points(id), book_id TEXT NOT NULL REFERENCES books(id),
    PRIMARY KEY (point_id, book_id));
CREATE TABLE examples (point_id TEXT NOT NULL REFERENCES points(id), ord INTEGER NOT NULL, jp TEXT NOT NULL,
    segs TEXT NOT NULL, en TEXT NOT NULL, fa TEXT NOT NULL, PRIMARY KEY (point_id, ord));
CREATE TABLE questions (point_id TEXT NOT NULL REFERENCES points(id), ord INTEGER NOT NULL, jp TEXT NOT NULL,
    segs TEXT NOT NULL, options TEXT NOT NULL, en TEXT NOT NULL, fa TEXT NOT NULL, PRIMARY KEY (point_id, ord));
CREATE TABLE links (point_id TEXT NOT NULL REFERENCES points(id), other_id TEXT NOT NULL REFERENCES points(id),
    PRIMARY KEY (point_id, other_id));
CREATE INDEX ix_points_lesson ON points(lesson_id, ord);
"""


def parse(text: str, name: str = "") -> list:
    """[{id, level, title_en, title_fa, points: [...]}] from one level file"""
    lessons = []
    for n, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        where = f"{name}:{n}"
        if not line:
            continue
        if line.startswith("== "):
            lid, en, fa, *mark = [x.strip() for x in line[3:].split(" | ")]
            if mark not in ([], ["extra"]):
                raise ValueError(f"{where}: a lesson can only be marked 'extra'")
            lessons.append({"id": lid, "level": lid.split("-")[0], "title_en": en, "title_fa": fa, "extra": bool(mark), "points": []})
        elif line.startswith("# "):
            pid, pattern = [x.strip() for x in line[2:].split(" | ", 1)]
            lessons[-1]["points"].append({"id": pid, "pattern": pattern, "ex": [], "q": [], "where": where})
        else:
            key, _, val = line.partition(":")
            p, val = lessons[-1]["points"][-1], val.strip()
            if key in ("ex", "q"):
                parts = [x.strip() for x in val.split(" | ")]
                if len(parts) != 3:
                    raise ValueError(f"{where}: needs Japanese | English | Persian")
                m = re.fullmatch(r"([^{}]*)\{([^{}]+)\}([^{}]*)", parts[0])
                if not m:
                    raise ValueError(f"{where}: mark the grammar once with {{ }}")
                p[key].append({"before": m[1], "in": [x.strip() for x in m[2].split(" / ")] if key == "q" else [m[2]],
                               "after": m[3], "en": parts[1], "fa": parts[2]})
            elif key in ONE:
                p[key] = val
            else:
                raise ValueError(f"{where}: unknown line {key!r}")
    return lessons


def books_of(p: dict) -> list:
    return [b for b in re.split(r",\s*", p.get("books", "")) if b != "-"]


def problems(lessons: list, books: set) -> list:
    out, ids = [], [p["id"] for L in lessons for p in L["points"]]
    out += [f"id used twice: {i}" for i in {i for i in ids if ids.count(i) > 1}]
    for L in lessons:
        for p in L["points"]:
            bad = lambda msg: out.append(f"{p['id']}: {msg}")
            if not re.fullmatch(rf"G-{L['level']}-\d{{3}}", p["id"]):
                bad("id must be G-<level>-<three digits>")
            for k in ONE[:-1]:
                if not p.get(k):
                    bad(f"missing {k}")
            for b in books_of(p):
                if b not in books:
                    bad(f"unknown book {b}")
            for s in filter(None, re.split(r",\s*", p.get("see", ""))):
                if s not in ids or s == p["id"]:
                    bad(f"see: {s} doesn't exist")
            if len(p["ex"]) < 2 or not p["q"]:
                bad("needs 2 examples and a question")
            for q in p["q"]:
                if len(q["in"]) != 4 or len(set(q["in"])) != 4:
                    bad("a question needs 4 different options")
    return out


def persian(terms: dict):
    """'V-dictionary + ことだ' → 'شکل فرهنگ‌لغت + ことだ'. Each Persian term is isolated and stays
    on one line, so the pattern keeps its order."""
    rx = re.compile("|".join(rf"(?<![A-Za-z]){re.escape(t)}(?![A-Za-z0-9])" for t in sorted(terms, key=len, reverse=True)))

    def turn(text: str, where: str) -> str:
        left = re.findall(r"[A-Za-z]+", rx.sub("", text))
        if left:
            sys.exit(f"{where}: no Persian in terms.tsv for {left} in {text!r}")
        return rx.sub(lambda m: f"\u2068{terms[m[0]].replace(' ', NBSP)}\u2069", text)
    return turn


def main():
    sys.path.insert(0, HERE)
    from it_furigana import FIX, ruby

    books = [l.rstrip("\n").split("\t") for l in open(os.path.join(SRC, "books.tsv"), encoding="utf-8")][1:]
    # readings the dictionary gets wrong; may span words (何を なにを)
    fix = {**FIX, **dict(l.rstrip("\n").split("\t") for l in list(open(os.path.join(SRC, "readings.tsv"), encoding="utf-8"))[1:])}
    fa = persian(dict(l.rstrip("\n").split("\t") for l in list(open(os.path.join(SRC, "terms.tsv"), encoding="utf-8"))[1:]))
    lessons = []
    for f in sorted(glob.glob(os.path.join(SRC, "N[1-5].txt")), key=lambda f: LEVELS.index(os.path.basename(f)[:2])):
        lessons += parse(open(f, encoding="utf-8").read(), os.path.basename(f))
    bad = problems(lessons, {b[0] for b in books})
    if bad:
        sys.exit("\n".join(bad))

    def segs(before, mid, after):
        """[[text, furigana, 1 when it is the grammar]]"""
        text, out, pos = before + mid + after, [], 0
        cuts = (len(before), len(before) + len(mid))
        for s, r in ruby(text, fix):
            a = pos
            pos += len(s)
            pts = [a] + [c for c in cuts if a < c < pos] + [pos]
            if r and len(pts) > 2:
                sys.exit(f"furigana crosses the marked grammar: {text} ({s})")
            for x, y in zip(pts, pts[1:]):
                out.append([text[x:y], r, int(cuts[0] <= x < cuts[1])])
        return json.dumps(out, ensure_ascii=False, separators=(",", ":"))

    if os.path.exists(OUT):
        os.remove(OUT)
    db = sqlite3.connect(OUT)
    db.executescript(SCHEMA)
    db.executemany("INSERT INTO books VALUES (?,?,?)", [b[:3] for b in books])
    for i, L in enumerate(lessons):
        db.execute("INSERT INTO lessons VALUES (?,?,?,?,?,?)", (L["id"], L["level"], i, L["title_en"], L["title_fa"], int(L["extra"])))
        for j, p in enumerate(L["points"]):
            db.execute("INSERT INTO points VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                       (p["id"], L["id"], L["level"], j, p["pattern"], fa(p["pattern"], p["id"]), p["form"], fa(p["form"], p["id"]), p["en"], p["fa"], p["note-en"], p["note-fa"]))
            db.executemany("INSERT INTO point_books VALUES (?,?)", [(p["id"], b) for b in books_of(p)])
            for k, x in enumerate(p["ex"]):
                db.execute("INSERT INTO examples VALUES (?,?,?,?,?,?)", (p["id"], k, x["before"] + x["in"][0] + x["after"],
                           segs(x["before"], x["in"][0], x["after"]), x["en"], x["fa"]))
            for k, x in enumerate(p["q"]):
                opts = [[s[:2] for s in json.loads(segs("", o, ""))] for o in x["in"]]
                db.execute("INSERT INTO questions VALUES (?,?,?,?,?,?,?)", (p["id"], k, x["before"] + x["in"][0] + x["after"],
                           segs(x["before"], x["in"][0], x["after"]), json.dumps(opts, ensure_ascii=False, separators=(",", ":")),
                           x["en"], x["fa"]))
    # a comparison goes both ways
    pairs = {(p["id"], s) for L in lessons for p in L["points"] for s in filter(None, re.split(r",\s*", p.get("see", "")))}
    db.executemany("INSERT INTO links VALUES (?,?)", sorted(pairs | {(b, a) for a, b in pairs}))
    db.commit()
    db.execute("VACUUM")
    print({t: db.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
           for t in ("books", "lessons", "points", "examples", "questions", "links")})


if __name__ == "__main__":
    main()
