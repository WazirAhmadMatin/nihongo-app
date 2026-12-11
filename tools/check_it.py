"""Check backend/data/it_japanese.json: fields, references, lengths, and (with --book) no copied runs.

python3 tools/check_it.py [--book book.txt]
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "backend", "data", "it_japanese.json")
RUN = 12
COMMON = ["よろしくお願いいたします", "よろしくお願いします", "お疲れさまです", "ありがとうございます",
          "お世話になっております", "申し訳ございません", "申し訳ありません", "少々お待ちください",
          "失礼いたします", "承知いたしました", "承知しました", "かしこまりました", "ご確認ください",
          "ご確認をお願いいたします", "ご確認をお願いします",
          "てもよろしいでしょうか", "ありがとうございました", "ご覧ください", "お願いいたします"]
WHO = {"main", "man", "woman2"}


def jp_texts(d):
    """Every Japanese string we wrote, with a label."""
    for v in d["vocab"]:
        yield v["id"], v["example"]
    for e in d["expressions"]:
        yield e["id"], e["phrase"]
        for l in e["dialogue"]:
            yield e["id"], l["jp"]
    for m in d["missions"]:
        for l in m["dialogue"]:
            yield m["id"], l["jp"]
        for q in m["quiz"]:
            yield m["id"], q["situation"]
            for o in q["options"]:
                yield m["id"], o
    for t in d["templates"]:
        yield t["id"], t["subject"]
        for line in t["body"].split("\n"):
            yield t["id"], line
    for dr in d["drills"]:
        for line in dr["spec"].split("\n"):
            yield dr["id"], line


def problems(d, book=None):
    out = []
    units = {u["id"] for u in d["units"]}
    vids = {v["id"] for v in d["vocab"]}
    eids = {e["id"] for e in d["expressions"]}
    for v in d["vocab"]:
        for k in ("term", "reading", "meaning", "example", "example_en", "level"):
            if not v.get(k):
                out.append(f"{v['id']}: missing {k}")
        if v["unit"] not in units:
            out.append(f"{v['id']}: unknown unit")
        if len(v["example"]) > 45:
            out.append(f"{v['id']}: example too long")
    for e in d["expressions"]:
        for k in ("phrase", "reading", "meaning", "when", "unit", "register", "dialogue"):
            if not e.get(k):
                out.append(f"{e['id']}: missing {k}")
        if e.get("unit") not in units:
            out.append(f"{e['id']}: unknown unit")
        if not 2 <= len(e["dialogue"]) <= 4:
            out.append(f"{e['id']}: dialogue must have 2-4 lines")
        for l in e["dialogue"]:
            if l["who"] not in WHO:
                out.append(f"{e['id']}: bad role {l['who']}")
            if len(l["jp"]) > 48:
                out.append(f"{e['id']}: line too long")
    for m in d["missions"]:
        if m["unit"] not in units:
            out.append(f"{m['id']}: unknown unit")
        for l in m["dialogue"]:
            if l["who"] not in WHO:
                out.append(f"{m['id']}: bad role {l['who']}")
        for r in m.get("vocab", []):
            if r not in vids:
                out.append(f"{m['id']}: unknown vocab {r}")
        for r in m.get("expressions", []):
            if r not in eids:
                out.append(f"{m['id']}: unknown expression {r}")
        for q in m["quiz"]:
            if not 0 <= q["answer"] < len(q["options"]):
                out.append(f"{m['id']}: bad answer index")
    for dr in d["drills"]:
        for q in dr["questions"]:
            if not 0 <= q["answer"] < len(q["options"]):
                out.append(f"{dr['id']}: bad answer index")
    if book:
        text = re.sub(r"\s+", "", book)
        for label, s in jp_texts(d):
            s2 = s
            for c in COMMON:
                s2 = s2.replace(c, "|")
            for part in re.split(r"[|\s]", s2):
                for i in range(len(part) - RUN + 1):
                    if part[i:i + RUN] in text:
                        out.append(f"{label}: too close to the book: …{part[i:i+RUN]}…")
                        break
    return out


if __name__ == "__main__":
    d = json.load(open(DATA))
    book = None
    if "--book" in sys.argv:
        book = open(sys.argv[sys.argv.index("--book") + 1]).read()
    p = problems(d, book)
    print({k: len(v) for k, v in d.items()})
    print("\n".join(p) if p else "no problems")
    sys.exit(1 if p else 0)
