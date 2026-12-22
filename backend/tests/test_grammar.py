"""The grammar course: the content, the lessons, and grammar in the one review deck."""
import json
import os
import re
import sys
from datetime import timedelta

import grammar
import userdb

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
sys.path.insert(0, os.path.join(ROOT, "tools"))
import build_grammar as build  # noqa: E402

FIRST = grammar.LESSONS[0]


def _sources():
    out = []
    for lv in grammar.LEVELS:
        with open(os.path.join(build.SRC, f"{lv}.txt"), encoding="utf-8") as f:
            out += build.parse(f.read(), lv)
    return out


def _finish(client, h, lesson=FIRST, missed=0):
    ids = lesson["points"]
    return client.post(f"/grammar/lessons/{lesson['id']}/finish", json={"right": ids[missed:], "missed": ids[:missed]}, headers=h)


# ── Content ───────────────────────────────────────────────────────────────────
def test_sources_are_complete():
    with open(os.path.join(build.SRC, "books.tsv"), encoding="utf-8") as f:
        books = {line.split("\t")[0] for line in list(f)[1:]}
    assert build.problems(_sources(), books) == []


def test_the_database_matches_the_sources():
    """If this fails: python3 tools/build_grammar.py"""
    src = _sources()
    assert [(L["id"], L["title_en"], L["title_fa"], [p["id"] for p in L["points"]]) for L in src] == \
        [(L["id"], L["title_en"], L["title_fa"], L["points"]) for L in grammar.LESSONS]
    for p in (p for L in src for p in L["points"]):
        g = grammar.BY_ID[p["id"]]
        assert [p[k] for k in ("pattern", "form", "en", "fa", "note-en", "note-fa")] == \
            [g[k] for k in ("pattern", "form", "meaning_en", "meaning_fa", "note_en", "note_fa")]
        assert [(x["before"] + x["in"][0] + x["after"], x["en"], x["fa"]) for x in p["ex"]] == \
            [(x["jp"], x["en"], x["fa"]) for x in g["examples"]]
        assert [(q["in"], q["en"], q["fa"]) for q in p["q"]] == \
            [(["".join(s for s, _ in o) for o in q["options"]], q["en"], q["fa"]) for q in g["questions"]]


def test_persian_readers_see_no_english_in_a_pattern():
    for p in grammar.BY_ID.values():
        assert not re.search("[A-Za-z]", p["pattern_fa"] + p["form_fa"]), p["id"]


def test_sentences_have_furigana_and_marked_grammar():
    kanji = re.compile(r"[\u4e00-\u9fff々]")
    for p in grammar.BY_ID.values():
        for x in p["examples"] + p["questions"]:
            assert any(g for _, _, g in x["segs"]) and not all(g for _, _, g in x["segs"]), p["id"]
            for text, furi, _ in x["segs"]:
                assert bool(kanji.search(text)) == bool(furi), (p["id"], text)


def test_persian_text_is_iranian():
    text = json.dumps(list(grammar.BY_ID.values()), ensure_ascii=False)
    for bad in ("شفاخانه", "جاپان", "افغانستان", "ي", "ك"):
        assert bad not in text, bad


# ── Lessons ───────────────────────────────────────────────────────────────────
def test_a_lesson_from_start_to_deck(client, user):
    uid, h = user
    o = client.get("/grammar", headers=h).json()
    assert o["next"] == FIRST["id"] and o["levels"][0]["lessons"][0]["best"] is None
    L = client.get(f"/grammar/lessons/{FIRST['id']}", headers=h).json()
    assert [p["id"] for p in L["points"]] == FIRST["points"] and L["points"][0]["me"]["state"] == "new"
    assert len(L["points"][0]["questions"][0]["options"]) == 4

    n = len(FIRST["points"])
    r = _finish(client, h, missed=1).json()
    assert (r["correct"], r["total"], r["added"], r["paw_earned"]) == (n - 1, n, n, grammar.PAW)
    assert r["next"]["id"] == grammar.LESSONS[1]["id"]
    tomorrow = (userdb.today(userdb.get_user(uid)) + timedelta(days=1)).isoformat()
    states = userdb.item_states(uid, FIRST["points"])
    assert {(s["state"], s["due"]) for s in states.values()} == {("learning", tomorrow)}
    me = client.get("/me", headers=h).json()
    assert me["streak"]["studied_today"] and me["grammar"]["started"] and me["grammar"]["today"]
    # again: a better score is kept, a worse one isn't, and the points are paid once
    assert _finish(client, h).json() | {"next": None} == \
        {"pct": 100, "correct": n, "total": n, "added": 0, "paw_earned": 0, "next": None}
    _finish(client, h, missed=n)
    assert client.get("/grammar", headers=h).json()["levels"][0]["lessons"][0]["best"] == 100
    road = client.get("/stats", headers=h).json()["road"]["grammar"]
    assert road["done"] == 1 and road["total"] >= 12


def test_what_a_lesson_refuses(client, user):
    _, h = user
    ids = FIRST["points"]
    post = lambda lesson, **b: client.post(f"/grammar/lessons/{lesson}/finish", json=b, headers=h).status_code
    assert post(FIRST["id"], right=ids[1:]) == 400 and post(FIRST["id"], right=ids, missed=ids[:1]) == 400
    assert post("N4-99", right=[]) == 404
    assert client.get("/grammar/lessons/N4-99", headers=h).status_code == 404
    assert client.get("/grammar/points/G-N4-999", headers=h).status_code == 404


def test_the_first_level_is_open_to_all_and_the_rest_wait(client, locked_user):
    uid, h = locked_user
    assert client.get("/me", headers=h).json()["grammar"] == {"started": False, "today": False, "next": {
        **{k: FIRST[k] for k in ("id", "level", "title_en", "title_fa")}, "played": grammar._played(FIRST)}}
    late = next(L for L in grammar.LESSONS if L["level"] != FIRST["level"])
    assert client.get(f"/grammar/lessons/{late['id']}", headers=h).status_code == 403
    assert _finish(client, h, late).status_code == 403
    assert client.get(f"/grammar/points/{late['points'][0]}", headers=h).json()["open"] is False
    assert client.get(f"/grammar/lessons/{FIRST['id']}", headers=h).status_code == 200


# ── Pages and cards ───────────────────────────────────────────────────────────
def test_a_grammar_page_links_both_ways(client, user):
    _, h = user
    p = next(p for p in grammar.BY_ID.values() if p["links"])
    page = client.get(f"/grammar/points/{p['id']}", headers=h).json()
    assert page["lesson"]["id"] == p["lesson_id"] and page["open"]
    for other in page["links"]:
        assert p["id"] in grammar.BY_ID[other["id"]]["links"]


def test_grammar_is_reviewed_in_the_deck_with_a_new_sentence_each_time(client, user):
    uid, h = user
    _finish(client, h)
    due = lambda: client.get("/deck?kinds=grammar", headers=h).json()["items"]
    assert due() == []
    seen = []
    for _ in range(2):
        with userdb.conn() as c:
            c.execute("UPDATE cards SET due='2000-01-01' WHERE user_id=? AND word_id=?", (uid, FIRST["points"][0]))
        [x] = due()
        assert x["kind"] == "grammar" and x["grammar"]["id"] == x["id"] == FIRST["points"][0]
        seen.append(x["grammar"]["example"]["jp"])
        assert client.post("/review/grade", json={"word_id": x["id"], "grade": 2}, headers=h).status_code == 200
    assert len(set(seen)) == 2
    assert userdb.item_states(uid, [x["id"]])[x["id"]]["state"] == "known"


def test_a_word_page_shows_grammar_that_uses_it(client, user):
    _, h = user
    from vocab import WORDS
    w = next(w for w in WORDS if w["kanji"] in grammar.BY_WORD)
    got = client.get(f"/words/{w['id']}", headers=h).json()["grammar"]
    assert got and all(any(w["kanji"] in x["jp"] for x in grammar.BY_ID[g["id"]]["examples"]) for g in got)


# ── Played lessons (manga scenes) ─────────────────────────────────────────────
def test_the_scenes_match_their_source():
    """If this fails: python3 tools/build_scenes.py"""
    import build_scenes
    with open(build_scenes.SRC, encoding="utf-8") as f:
        scenes = build_scenes.parse(f.read())
    assert build_scenes.problems(scenes) == [] and scenes == grammar.SCENES
    assert set(scenes) <= set(grammar.BY_ID)
    text = json.dumps(scenes, ensure_ascii=False)
    assert not any(bad in text for bad in ("شفاخانه", "جاپان", "افغانستان", "ي", "ك"))


def test_every_picture_a_scene_names_is_drawn():
    src = os.path.join(ROOT, "frontend", "src")
    with open(os.path.join(src, "grammar", "art.jsx"), encoding="utf-8") as f:
        art = f.read()
    drawn = lambda name: re.search(rf"^  (DRAWN\.)?{name}: <|^DRAWN\.{name} = | DRAWN\.{name} = ", art, re.M)
    for pid, s in grammar.SCENES.items():
        panels = [(x["bg"].split(), [x["sprite"]]) for x in s["panels"]]
        for (place, *more), sprites in [*panels, (s["last"]["bg"].split(), [x for _, x in s["last"]["cats"]])]:
            assert place in ("dots", "text", "old", "noren", "tea", "sign") or drawn(place) \
                or os.path.exists(os.path.join(src, "assets", "manga", f"{place}.webp")), (pid, place)
            assert all(drawn(x[1:]) for x in more if x[0] == "*"), pid
            assert all(os.path.exists(os.path.join(src, "assets", "sprites", f"{x}.webp")) for x in sprites), pid
        assert not s["last"]["prop"] or drawn(s["last"]["prop"]), pid


def test_a_lesson_is_played_when_all_its_points_have_a_scene(client, user):
    _, h = user
    get = lambda i: client.get(f"/grammar/lessons/{i}", headers=h).json()
    L = get("N5-07")
    assert L["played"] and all(p["scene"]["tiles"] for p in L["points"])
    listed = {x["id"]: x["played"] for lv in client.get("/grammar", headers=h).json()["levels"] for x in lv["lessons"]}
    assert all(on for i, on in listed.items() if i.startswith("N5"))         # all of N5 is told in scenes
    read = next(L for L in grammar.LESSONS if not grammar._played(L))
    assert listed[read["id"]] is False
    plain = get(read["id"])
    assert plain["played"] is False and plain["points"][0]["scene"] is None
    assert _finish(client, h, grammar.LESSON["N5-07"], missed=1).json()["added"] == len(L["points"])
