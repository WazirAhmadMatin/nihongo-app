"""The Expressions section: its content (sets, Persian, furigana), the check's questions, and the review deck."""
import json
import os
import random
import re
import subprocess
import sys

import expressions as ex
import items
import userdb

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
SRC = os.path.join(ROOT, "data", "expressions")


def _text(segs):
    return "".join(s for s, _ in segs)


def test_every_phrase_of_the_app_is_whole():
    phrases = {p["id"]: p for p in json.load(open(os.path.join(ROOT, "backend", "data", "phrases.json"), encoding="utf-8"))}
    ids = [i for s in ex.SETS.values() for i in s["ids"]]
    assert len(ids) == len(set(ids)) == len(ex.BY_ID)
    for s in ex.SETS.values():
        assert 5 <= len(s["ids"]) <= 9 and s["title"]["en"] and s["title"]["fa"], s["id"]
    for i, x in ex.BY_ID.items():
        p = phrases[i]
        assert p["source"] != "grammar", i                       # patterns belong to the grammar section
        assert _text(x["ruby"]) == p["phrase"], i                # rebuilt after the last edit of phrases.json
        assert [_text(ln["ruby"]) for ln in x["dialogue"]] == [ln["jp"] for ln in p["dialogue"]], i
        assert all(not re.search(r"[㐀-鿿々]", s) or r for ln in [x["ruby"], *(d["ruby"] for d in x["dialogue"])] for s, r in ln), i
        assert bool(x["en"]["warning"]) == bool(x["fa"]["warning"]), i


def test_the_built_file_has_the_latest_persian():
    rows = [ln.rstrip("\n").split("\t") for ln in open(os.path.join(SRC, "persian.tsv"), encoding="utf-8") if ln.startswith("P-")]
    assert {r[0] for r in rows} == set(ex.BY_ID)
    for i, meaning, when, lines in rows:
        x = ex.BY_ID[i]
        assert (x["fa"]["meaning"], x["fa"]["when"], [d["fa"] for d in x["dialogue"]]) == (meaning, when, lines.split(" | ")), i
        text = meaning + when + lines
        assert not re.search(r"[يك]|ه‌ی\b", text), i             # Persian letters, and هٔ
        assert not re.search(r"[۰-۹]/[۰-۹]", text), i


def test_kansai_extras():
    rows = [ln.rstrip("\n").split("\t") for ln in open(os.path.join(SRC, "kansai.tsv"), encoding="utf-8") if ln.startswith("P-")]
    assert len(rows) == len({r[0] for r in rows}) == sum(1 for x in ex.BY_ID.values() if x["kansai"])
    for i, said, en, fa in rows:
        x = ex.BY_ID[i]
        assert _text(x["kansai"]["ruby"]) == said != x["phrase"] and (x["kansai"]["en"], x["kansai"]["fa"]) == (en, fa), i
        assert all(not re.search(r"[㐀-鿿々]", s) or r for s, r in x["kansai"]["ruby"]), i
        assert re.match(r"[؀-ۿ]", fa) and not re.search(r"[يك]|ه‌ی\b", fa), i


def test_questions_have_one_right_answer():
    rng = random.Random(4)
    for sid in ex.SETS:
        for _ in range(5):
            qs = ex.questions(sid, rng)
            assert {q["id"] for q in qs} == set(ex.SETS[sid]["ids"])
            for q in qs:
                got = [c["id"] for c in q["choices"]]
                assert len(set(got)) == 4 and got[q["answer"]] == q["id"], q["id"]
                assert not set(got) & set(ex.DATA["items"][q["id"]]["alike"]), q["id"]
                if q["type"] == "gap":
                    g, x = q["gap"], ex.BY_ID[q["id"]]
                    said = x["phrase"].strip("〜…！？")
                    assert _text(g["before"]) + said + _text(g["after"]) == _text(x["dialogue"][g["line"]]["ruby"])


def test_a_finished_set_joins_the_reviews(client, user):
    uid, h = user
    o = client.get("/expressions", headers=h).json()
    assert o["done"] == 0 and o["next"] == o["chapters"][0]["sets"][0]["id"]
    s = client.get(f"/expressions/{o['next']}", headers=h).json()
    ids = [x["id"] for x in s["items"]]
    r = client.post(f"/expressions/{o['next']}/finish", json={"missed": [ids[0], "P-9999"]}, headers=h).json()
    assert (r["correct"], r["total"], r["added"], r["paw_earned"]) == (len(ids) - 1, len(ids), len(ids), ex.PAW)
    with userdb.conn() as c:
        due = {x["word_id"]: x["due"] for x in c.execute("SELECT word_id, due FROM cards WHERE user_id=? AND kind='expression'", (uid,))}
    assert set(due) == set(ids) and due[ids[0]] < min(due[i] for i in ids[1:])      # the missed one comes back first
    assert client.get("/me", headers=h).json()["streak"]["studied_today"]
    after = client.get("/expressions", headers=h).json()
    assert after["done"] == 1 and after["learned"] == len(ids) and after["next"] != o["next"]
    again = client.post(f"/expressions/{o['next']}/finish", json={"missed": []}, headers=h).json()
    assert again["added"] == 0 and again["paw_earned"] == 0

    with userdb.conn() as c:
        c.execute("UPDATE cards SET due='2000-01-01' WHERE user_id=? AND word_id=?", (uid, ids[0]))
    d = client.get("/deck", headers=h).json()
    card = next(x for x in d["items"] if x["id"] == ids[0])
    assert card["kind"] == items.kind_of(ids[0]) == "expression" and card["expression"]["fa"]["meaning"] and not card["is_new"]
    assert client.post("/review/grade", json={"word_id": ids[0], "grade": 2}, headers=h).json()["interval"] >= 1


def test_unknown_set(client, user):
    _, h = user
    assert client.get("/expressions/nope", headers=h).status_code == 404
    assert client.post("/expressions/nope/finish", json={}, headers=h).status_code == 404


def test_phrases_are_not_too_long_for_a_card():
    r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "check_phrases.py")], capture_output=True, text=True)
    assert r.returncode == 0, r.stdout
