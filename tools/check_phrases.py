"""Checks backend/data/phrases.json before anything is posted.

- every field is there, ids unique, roles known, lengths fit a picture card
- no Japanese line is copied from a source book: no 12+ character run in common, after leaving
  out the phrase itself and everyday formulas
  (give the book's text with --book; scanned books without text are only used for topics)
Usage: python tools/check_phrases.py [--book book.txt ...]
"""
import argparse, json, os, re, sys

HERE = os.path.dirname(__file__)
a = argparse.ArgumentParser()
a.add_argument("--book", action="append", default=[])
args = a.parse_args()
P = json.load(open(os.path.join(HERE, "..", "backend", "data", "phrases.json"), encoding="utf-8"))
NEED = ["id", "category", "source", "level", "phrase", "reading", "meaning", "when", "feeling", "register",
        "dialogue", "upgrade", "tags", "warning", "status"]
ROLES = {"main", "man", "woman2"}
problems = []
ids = set()
for p in P:
    pid = p.get("id", "?")
    for k in NEED:
        if k not in p:
            problems.append(f"{pid}: missing {k}")
    if pid in ids:
        problems.append(f"{pid}: id used twice")
    ids.add(pid)
    if p.get("level") not in ("N5", "N4", "N3", "N2", "N1"):
        problems.append(f"{pid}: level {p.get('level')}")
    if not 2 <= len(p.get("dialogue", [])) <= 4:
        problems.append(f"{pid}: dialogue should have 2-4 lines")
    for line in p.get("dialogue", []):
        if line.get("who") not in ROLES:
            problems.append(f"{pid}: unknown speaker {line.get('who')}")
        if len(line.get("jp", "")) > 40:
            problems.append(f"{pid}: line too long for a card: {line['jp']}")
        if not line.get("en"):
            problems.append(f"{pid}: line without English")
    if len(p.get("meaning", "")) > 60:
        problems.append(f"{pid}: meaning too long")

books = []
for b in args.book:
    books.append(re.sub(r"\s+", "", open(b, encoding="utf-8", errors="ignore").read()))
RUN = 12
# Set phrases belong to nobody: the entry's own phrase, its forms and everyday formulas are left out
COMMON = ["ありがとうございます", "ありがとうございました", "すみません", "いえいえ", "お願いします", "失礼します",
          "お世話になっております", "お世話になります", "よろしくお願いします", "少々お待ちください"]
for p in P:
    own = [p["phrase"].strip("〜")] + [v.strip("〜") for v in p["register"].values() if v] + COMMON
    for line in p["dialogue"]:
        t2 = re.sub(r"\s+", "", line["jp"])
        for o in sorted(own, key=len, reverse=True):
            t2 = t2.replace(o, "｜")
        for i in range(0, max(0, len(t2) - RUN) + 1):
            chunk = t2[i:i + RUN]
            if len(chunk) == RUN and any(chunk in b for b in books):
                problems.append(f"{p['id']}: too close to a book: …{chunk}…")
                break
print(f"{len(P)} phrases checked")
print("\n".join(problems) if problems else "no problems")
sys.exit(1 if problems else 0)
