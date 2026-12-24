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
    src, built = _sources(), grammar._read()[1]
    assert [(L["id"], L["title_en"], L["title_fa"], [p["id"] for p in L["points"]]) for L in src] == \
        [(L["id"], L["title_en"], L["title_fa"], L["points"]) for L in grammar.LESSONS]
    for p in (p for L in src for p in L["points"]):
        g = built[p["id"]]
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
        {"pct": 100, "correct": n, "total": n, "added": 0, "paw_earned": 0, "next": None, "opened": None}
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
        k: FIRST[k] for k in ("id", "level", "title_en", "title_fa")}}
    late = next(L for L in grammar.LESSONS if L["level"] != FIRST["level"])
    assert client.get(f"/grammar/lessons/{late['id']}", headers=h).status_code == 403
    assert _finish(client, h, late).status_code == 403
    assert client.get(f"/grammar/points/{late['points'][0]}", headers=h).json()["open"] is False
    assert client.get(f"/grammar/lessons/{FIRST['id']}", headers=h).status_code == 200


# ── Pages and cards ───────────────────────────────────────────────────────────
def test_a_grammar_page_links_both_ways(client, user):
    _, h = user
    p = next(p for p in grammar.BY_ID.values() if p["links"] and p["level"] == "N3")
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


def test_extra_grammar_is_marked_and_comes_after_the_core_lessons(client, user):
    _, h = user
    levels = client.get("/grammar", headers=h).json()["levels"]
    for L in levels:
        marks = [x["extra"] for x in L["lessons"]]
        assert marks == sorted(marks)
        assert all(p["extra"] == x["extra"] for x in L["lessons"] for p in x["points"])
    assert sum(p["extra"] for p in grammar.BY_ID.values()) == 119


# ── Lessons with practice ──────────────────────────────────────────────────────────────────────────────────────────────────────────
def test_the_practice_matches_its_source():
    """If this fails: python3 tools/build_practice.py"""
    import build_practice
    with open(build_practice.SRC, encoding="utf-8") as f:
        points = build_practice.parse(f.read())
    assert build_practice.problems(points) == [] and points == grammar.PRACTICE
    assert set(points) <= set(grammar.BY_ID)
    text = json.dumps(points, ensure_ascii=False)
    assert not any(bad in text for bad in ("شفاخانه", "جاپان", "افغانستان", "ي", "ك"))
    ids = [i for xs in grammar.EXAMPLES.values() for x in xs for i in [x["source"].get("id")] if i]
    assert len(set(ids)) == len(ids)                                        # no real sentence twice


def test_every_point_has_eight_examples_from_easy_to_hard():
    """If this fails: python3 tools/build_grammar.py && python3 tools/build_examples.py"""
    import build_examples
    assert json.loads(json.dumps(build_examples.build())) == grammar.EXAMPLES
    done = {pid[2:4] for pid in grammar.EXAMPLES}
    for pid, p in grammar.BY_ID.items():
        if p["level"] not in done:
            continue
        xs = p["examples"]
        assert len(xs) >= 8 and {x["step"] for x in xs} == {0, 1, 2}, pid
        assert [x["step"] for x in xs] == sorted(x["step"] for x in xs), pid
        assert all(x["source"]["site"] in ("tatoeba", "aozora", "own") for x in xs), pid
    text = json.dumps(grammar.EXAMPLES, ensure_ascii=False)
    assert not any(bad in text for bad in ("شفاخانه", "جاپان", "افغانستان", "ي", "ك"))


def test_a_page_lesson_lays_a_sentence_over_both_languages_and_can_be_heard(client, user):
    _, h = user
    get = lambda i: client.get(f"/grammar/lessons/{i}", headers=h).json()
    assert all(grammar._paged(L) for L in grammar.LESSONS if L["level"] == "N5")
    plain = get(next(L for L in grammar.LESSONS if not grammar._paged(L))["id"])
    assert not plain["paged"] and plain["points"][0]["practice"] is None
    L = get("N5-07")
    folder = os.path.join(os.path.dirname(grammar.HERE), "frontend", "public", "grammar_audio")
    clips = set(json.load(open(os.path.join(folder, "clips.json"), encoding="utf-8")))
    assert clips == set(grammar.spoken()) | set(grammar.told()) == {f[:-4] for f in os.listdir(folder) if f.endswith(".m4a")}
    for p in L["points"]:
        assert len(p["practice"]["ask"]["en"]) == len(p["practice"]["ask"]["fa"]) == 3
        assert len(p["examples"]) >= 8 and {x["snd"] for x in [p["practice"]["map"], *p["examples"]]} <= clips


def test_the_lessons_of_n5_and_n4_are_letters_with_every_point_in_them(client, user):
    _, h = user
    levels = {x["level"]: x for x in client.get("/grammar", headers=h).json()["levels"]}
    assert levels["N3"]["letter"] is None
    for lv in ("N5", "N4"):
        letter, lessons = levels[lv]["letter"], levels[lv]["lessons"]
        assert letter["about_en"] and letter["about_fa"] and list(letter["parts"]) == [L["id"] for L in lessons]
        for L in lessons:
            part = letter["parts"][L["id"]]
            assert part["snd"] in grammar.told() and part["en"] and part["fa"] and {p["id"] for p in L["points"]} == {s[2] for s in part["segs"]} - {""}


def _all_done(uid, level):
    with userdb.conn() as c:
        for L in (L for L in grammar.LESSONS if L["level"] == level):
            c.execute("INSERT INTO counters(user_id, key, value) VALUES (?,?,100)", (uid, f"grammar:l:{L['id']}"))


def test_n3_is_open_to_all_and_finishing_a_level_opens_the_next(client, locked_user, monkeypatch):
    uid, h = locked_user
    levels = lambda: {x["level"]: x for x in client.get("/grammar", headers=h).json()["levels"]}
    is_open = lambda: [lv for lv, x in levels().items() if x["open"]]
    assert is_open() == ["N5", "N3"]
    assert levels()["N3"]["case"] and levels()["N2"]["case"] is None and levels()["N2"]["after"] == "N3"          # a closed story isn't told
    r = client.get("/grammar/lessons/N2-01", headers=h)
    assert r.status_code == 403 and "Finish the grammar" in r.json()["detail"]
    _all_done(uid, "N5")
    assert client.get("/grammar", headers=h).json()["next"] is None                                             # N4 is closed: not sent past it to N3
    last = [L for L in grammar.LESSONS if L["level"] == "N3"][-1]
    _all_done(uid, "N3")
    with userdb.conn() as c:
        c.execute("DELETE FROM counters WHERE user_id=? AND key=?", (uid, f"grammar:l:{last['id']}"))
    assert is_open() == ["N5", "N3"] and client.get("/grammar", headers=h).json()["next"] == last["id"]
    r = _finish(client, h, last).json()
    assert r["opened"] == "N2" and r["next"]["id"] == "N2-01" and is_open() == ["N5", "N3", "N2"]
    assert _finish(client, h, last).json()["opened"] is None
    _all_done(uid, "N2")
    assert is_open() == ["N5", "N3", "N2", "N1"]


def test_an_unlocked_word_level_does_not_open_n2_grammar_and_the_owner_sees_all(client, user, monkeypatch):
    uid, h = user
    is_open = lambda: [x["level"] for x in client.get("/grammar", headers=h).json()["levels"] if x["open"]]
    assert is_open() == ["N5", "N4", "N3"]
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid))
    assert is_open() == ["N5", "N4", "N3", "N2", "N1"]


def test_a_case_lesson_compares_every_point(client, user):
    uid, h = user
    get = lambda path: client.get(f"/grammar{path}", headers=h)
    n3 = lambda: next(x for x in get("").json()["levels"] if x["level"] == "N3")
    level = n3()
    assert list(level["case"]["lessons"]) == [L["id"] for L in level["lessons"]]
    clue = level["case"]["lessons"]["N3-01"]
    ids = [p["id"] for p in level["lessons"][0]["points"]]
    assert level["open"] and "pairs" not in clue and {s[2] for s in clue["segs"]} - {""} == set(ids)
    L = get("/lessons/N3-01").json()
    assert sorted(x["id"] for pair in L["pairs"] for x in pair) == sorted(ids)
    assert clue["snd"] in grammar.told()
    assert all(x[k]["snd"] in grammar.spoken() for pair in L["pairs"] for x in pair for k in ("see", "try"))
    degree = next(p for p in get("/lessons/N3-05").json()["points"] if p["id"] == "G-N3-029")["examples"]              # くらい / ほど: the tab says くらい, so its own sentences come first
    assert [x["other"] for x in degree] == [False] * 4 + [True] * 4 and "ほど" not in "".join(x["jp"] for x in degree[:4])
    r = client.post("/grammar/lessons/N3-01/finish", headers=h, json={"right": ids, "missed": []})
    assert r.status_code == 200 and n3()["lessons"][0]["best"] is not None


def test_a_letter_is_read_aloud_whole():
    """The sentences the narrator says are the text on the page: none left out, none twice"""
    parts = [x["segs"] for of, k in ((grammar.LETTERS, "parts"), (grammar.CASES, "lessons")) for v in of.values() for x in v[k].values()]
    told = grammar.told()
    assert parts and all("".join(map(grammar.text_of, told[grammar.clip_id(grammar.text_of(p), grammar.TAKE_TOLD)])) == grammar.text_of(p) for p in parts)
