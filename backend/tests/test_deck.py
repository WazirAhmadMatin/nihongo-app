"""The one review deck: words, IT words, kanji and kana on one schedule, and moving old progress into it."""
import os
import sqlite3
import subprocess
import sys
import time
from datetime import timedelta

import pytest

import deck
import items
import it_japanese
import kana
import kanji
import userdb
import vocab


def _due_now(uid):
    with userdb.conn() as c:
        c.execute("UPDATE cards SET due='2000-01-01' WHERE user_id=?", (uid,))


def _cards(uid):
    with userdb.conn() as c:
        return {r["word_id"]: dict(r) for r in c.execute("SELECT * FROM cards WHERE user_id=?", (uid,))}


def test_ids_say_their_kind():
    assert [items.kind_of(x) for x in ("N5-0001", "U12", "IT-V-0001", "K:日", "A:あ", "G-N4-012")] == \
        ["word", "word", "it", "kanji", "kana", "grammar"]
    assert items.text_of("K:日") == "日" and items.text_of("N5-0001") == "N5-0001"


def _put(uid, kind_ids, due_ago=0, ivl=1):
    """Cards as if learned long ago, due `due_ago` days ago"""
    day = userdb.today(userdb.get_user(uid))
    with userdb.conn() as c:
        for i in kind_ids:
            userdb.save_card(c, uid, i, {"reps": 3, "interval": ivl, "ease": 2.5, "lapses": 0},
                             day - timedelta(days=due_ago), day - timedelta(days=60), reviewed=False)


N5 = [w["id"] for w in vocab.WORDS if w["level"] == "N5"]


def test_a_pile_becomes_one_fair_day(client, user):
    """10 new words a day: 40 reviews, the most urgent first; the rest waits and new words slow down"""
    uid, h = user
    userdb.update_settings(uid, new_per_day=10, level="N5")
    _put(uid, N5[:60], due_ago=2, ivl=60)                  # two days late on 60: can wait
    _put(uid, N5[60:90], due_ago=2, ivl=1)                 # two days late on 1: nearly forgotten
    _put(uid, ["K:日"], due_ago=0, ivl=1)
    d = client.get("/deck?limit=100", headers=h).json()
    assert (d["due"], d["later"], d["new"]) == (40, 51, 3)
    assert {x["id"] for x in d["items"][:31]} == {*N5[60:90], "K:日"}
    # each answer takes one off today's share, and the pile doesn't refill it
    for x in d["items"][:5]:
        client.post("/review/grade", json={"word_id": x["id"], "grade": 2}, headers=h)
    d = client.get("/deck", headers=h).json()
    assert (d["due"], d["later"], d["new"]) == (35, 51, 3)
    for x in client.get("/deck?limit=100", headers=h).json()["items"]:
        body = {"results": {"meaning": True, "reading": True, "word": True, "write": True}} if x["kind"] == "kanji" else {"grade": 2}
        client.post("/review/grade", json={"word_id": x["id"], **body}, headers=h)
    d = client.get("/deck", headers=h).json()
    assert (d["due"], d["later"], d["new"], d["items"]) == (0, 51, 0, [])
    me = client.get("/me", headers=h).json()
    assert next(x for x in me["path"] if x["id"] == "cards")["done"]      # the day is done
    with userdb.conn() as c:
        assert c.execute("SELECT value FROM counters WHERE user_id=? AND key='inbox_days'", (uid,)).fetchone()[0] == 1
    # going on is the learner's choice: a round of cards from the pile
    d = client.get("/deck?limit=20&more=1", headers=h).json()
    assert len(d["items"]) == 20 and d["later"] == 31 and d["new"] == 0


def test_a_missed_card_always_makes_the_day(client, user):
    uid, h = user
    userdb.update_settings(uid, new_per_day=5, level="N5")
    _put(uid, N5[:40], due_ago=5, ivl=1)
    _put(uid, [N5[50]], due_ago=0, ivl=90)
    userdb.record_quiz(uid, N5[50], False)
    d = client.get("/deck", headers=h).json()
    assert d["items"][0]["id"] == N5[50] and d["missed"] == 1 and (d["due"], d["later"]) == (25, 16)


def test_a_waiting_kanji_does_not_block_the_lesson(client, user):
    """Kanji that wait for another day are not in today's deck, so today's kanji lesson opens"""
    uid, h = user
    userdb.update_settings(uid, new_per_day=5, level="N5")
    _put(uid, N5[:30], due_ago=5, ivl=1)
    _put(uid, ["K:日"], due_ago=0, ivl=90)
    me = client.get("/me", headers=h).json()
    step = next(x for x in me["path"] if x["id"] == "kanji")
    assert "kanji" not in me["today"]["kinds"] and not step["locked"] and step["next"]
    assert client.get("/kanji", headers=h).json()["due"] == 0


@pytest.mark.parametrize("kinds", [["kanji"], ["word", "it"], ["grammar"]])
def test_a_page_reviews_exactly_what_its_button_says(client, user, kinds):
    """The Kanji page says "Review n kanji": those n open, no words, whatever else waits"""
    uid, h = user
    userdb.update_settings(uid, new_per_day=10, level="N5")
    _put(uid, N5[:30] + ["K:" + ch for ch in kanji.ORDER[:30]], due_ago=5, ivl=2)
    whole = client.get("/deck?limit=100", headers=h).json()
    part = client.get(f"/deck?limit=100&kinds={','.join(kinds)}", headers=h).json()
    old = [x["id"] for x in whole["items"] if x["kind"] in kinds]
    assert [x["id"] for x in part["items"]] == old and {x["kind"] for x in part["items"]} <= set(kinds)
    assert part["due"] == sum(whole["kinds"].get(k, 0) for k in kinds)
    if kinds == ["kanji"]:
        assert 0 < part["due"] < 30 and part["later"] == 30 - part["due"] and part["new"] == 0
        assert client.get("/kanji", headers=h).json()["due"] == part["due"]
        more = client.get("/deck?kinds=kanji&more=1&limit=100", headers=h).json()["items"]
        assert len(more) == 30 and {x["kind"] for x in more} == {"kanji"}       # going on stays with the kanji


def test_the_pile_shrinks_and_nobody_starves():
    """A learner who does each day's share: a pile of 300 is gone within weeks, with new words all the way"""
    n, cards, piles, new_total = 10, [{"reps": 2, "interval": 3.0, "ease": 2.5, "lapses": 0, "due": 0} for _ in range(300)], [], 0
    for day in range(90):
        due = sorted((x for x in cards if x["due"] <= day), key=lambda x: -(day - x["due"] + 1) / max(x["interval"], 1))
        today, fresh = due[:deck.day_size(n)], deck.new_pace(n, len(due))
        for i, x in enumerate(today):
            x.update(userdb.schedule(x, 0 if i % 10 == 0 else 2))          # one in ten forgotten
            x["due"] = day + max(1, round(x["interval"]))
        cards += [{**userdb.schedule(None, 2), "due": day + 1} for _ in range(fresh)]
        new_total += fresh
        assert fresh >= 3 and len(today) <= 40
        piles.append(len(due) - len(today))
    assert piles[0] == 260 and min(piles[:45]) == 0 and max(piles[45:]) < 150 and new_total > 350, (piles, new_total)


def test_one_deck_holds_every_kind(client, user):
    uid, h = user
    word = next(w for w in vocab.WORDS if w["kanji"] == "明日")
    client.post("/review/add", json={"word_id": word["id"]}, headers=h)
    client.post("/kanji/lesson/done", json={"kanji": ["日"]}, headers=h)
    client.post("/kana/finish", json={"lesson": "H1", "correct": 5, "total": 5, "right": list("あいうえお")}, headers=h)
    _due_now(uid)
    d = client.get("/deck?limit=100", headers=h).json()
    due = [x for x in d["items"] if not (x["is_new"] and x["id"] not in _cards(uid))]
    kinds = d["kinds"]
    assert "kana" not in kinds and kinds["kanji"] == 1 and kinds["word"] >= 1 and d["due"] == sum(kinds.values()) == len(due)
    assert client.get("/me", headers=h).json()["today"] | {"done": 0, "quizzes": 0} == \
        {"due": d["due"], "new": d["new"], "missed": 0, "kinds": kinds, "done": 0, "quizzes": 0}
    by = {x["id"]: x for x in d["items"]}
    # each card is tied to the others: the word to its kanji, the kanji to its words
    assert {"id": "K:日", "in_cards": True}.items() <= next(x for x in by[word["id"]]["links"] if x["label"] == "日").items()
    assert by["K:日"]["links"][0]["in_cards"] and by["K:日"]["questions"]
    # letters are reviewed apart, by a learner still on the alphabet
    only = client.get("/deck?kinds=kana", headers=h).json()
    assert {x["kind"] for x in only["items"]} == {"kana"} and only["new"] == 0 and only["due"] == 5
    assert next(x for x in only["items"] if x["id"] == "A:あ")["kana"]["r"] == "a"


def test_every_kind_is_graded_on_the_same_schedule(client, user):
    uid, h = user
    w = client.get("/deck", headers=h).json()["items"][0]["id"]
    client.post("/review/add", json={"word_id": w}, headers=h)
    client.post("/kanji/lesson/done", json={"kanji": ["日"]}, headers=h)
    client.post("/kana/finish", json={"lesson": "H1", "correct": 1, "total": 1, "right": ["あ"]}, headers=h)
    with userdb.conn() as c:
        c.execute("UPDATE cards SET ivl=10, reps=3, ease=2.5, stability=10, difficulty=5, last_review=?, added='1999-01-01', due='2000-01-01' "
                  "WHERE user_id=?", (time.time() - 10 * 86400, uid))
    before = client.get("/me", headers=h).json()["today"]
    waits = [client.post("/review/grade", json=body, headers=h).json()["interval"] for body in (
        {"word_id": w, "grade": 2}, {"word_id": "A:あ", "grade": 2},
        {"word_id": "K:日", "results": {"meaning": True, "reading": True, "word": True, "write": True}})]
    assert waits[0] == waits[1] == waits[2] == 32
    after = client.get("/me", headers=h).json()["today"]
    assert after["done"] == before["done"] + 3 and _cards(uid)["K:日"]["mastered"]
    with userdb.conn() as c:                   # one answer log too
        log = {r["word_id"]: r["kind"] for r in c.execute("SELECT word_id, kind FROM reviews WHERE user_id=?", (uid,))}
    assert log["A:あ"] == "srs:kana" and log["K:日"] == "srs:kanji" and log[w] == "srs"


def test_a_missed_kanji_comes_back_with_fresh_questions(client, user):
    uid, h = user
    client.post("/kanji/lesson/done", json={"kanji": ["日"]}, headers=h)
    with userdb.conn() as c:                   # a review that would not ask for writing
        c.execute("UPDATE cards SET ivl=3, reps=2, due='2000-01-01' WHERE user_id=? AND word_id='K:日'", (uid,))
    q = client.get("/deck", headers=h).json()["items"][0]["questions"]
    assert "write" not in {x["type"] for x in q}
    r = client.post("/review/grade", json={"word_id": "K:日", "results": {"meaning": False}}, headers=h).json()
    assert r["again"] and "write" in {x["type"] for x in r["item"]["questions"]}
    assert client.get("/me", headers=h).json()["today"]["kinds"]["kanji"] == 1       # still due today
    r = client.post("/review/grade", json={"word_id": "K:日", "results": {
        "meaning": True, "reading": True, "word": True, "write": True}}, headers=h).json()
    assert r["passed"] and r["interval"] == 1
    assert "kanji" not in client.get("/me", headers=h).json()["today"]["kinds"]


def test_bad_grades_are_refused(client, user):
    _, h = user
    client.post("/kanji/lesson/done", json={"kanji": ["日"]}, headers=h)
    post = lambda **b: client.post("/review/grade", json=b, headers=h).status_code
    assert post(word_id="K:日", grade=2) == 400                 # a kanji is graded by its checks
    assert post(word_id="N5-0001") == 400 and post(word_id="N5-0001", grade=7) == 400
    assert post(word_id="K:x", results={"meaning": True}) == 404 and post(word_id="A:x", grade=2) == 404
    assert post(word_id="K:月", results={"meaning": True}) == 404     # not learned yet
    assert post(word_id="G-N4-999", grade=2) == 404


def test_kana_and_kanji_do_not_count_as_words(client, user):
    uid, h = user
    client.post("/kanji/lesson/done", json={"kanji": ["日"]}, headers=h)
    client.post("/kana/finish", json={"lesson": "H1", "correct": 1, "total": 1, "right": ["あ"]}, headers=h)
    with userdb.conn() as c:
        c.execute("DELETE FROM cards WHERE user_id=? AND kind='word'", (uid,))
        c.execute("UPDATE cards SET ivl=30, due='2000-01-01' WHERE user_id=?", (uid,))
    new = client.get("/me", headers=h).json()["today"]["new"]
    client.post("/review/grade", json={"word_id": "A:あ", "grade": 0}, headers=h)
    import rewards
    with userdb.conn() as c:
        f = rewards.Facts(c, uid)
        assert f.known == 0 and f.met_ids == set()
    me = client.get("/me", headers=h).json()
    assert me["today"]["new"] == new and me["home"]["known"] == 0 and me["home"]["town"] == []
    s = client.get("/stats", headers=h).json()
    assert s["most_missed"] == [] and sum(x["known"] + x["learning"] for x in s["levels"]) == 0
    assert client.get("/words?mine=1", headers=h).json()["total"] == 0


def test_kana_cards_follow_the_course(client, user):
    uid, h = user
    day = userdb.today(userdb.get_user(uid))
    wait = lambda k: (_cards(uid)[f"A:{k}"]["due"], _cards(uid)[f"A:{k}"]["lapses"])
    fin = lambda **b: client.post("/kana/finish", json={"correct": 1, "total": 1, **b}, headers=h)
    fin(lesson="H1", missed=["あ"], right=["い"])
    assert wait("あ")[0] == (day + timedelta(days=1)).isoformat() and wait("い")[0] == (day + timedelta(days=2)).isoformat()
    # a test adds only what was missed; a right answer there on a card not due yet changes nothing
    fin(lesson="HT", missed=["ぬ"], right=["い", "か"])
    have = _cards(uid)
    assert "A:ぬ" in have and "A:か" not in have and wait("い")[0] == (day + timedelta(days=2)).isoformat()
    # a grade in the deck keeps the course's weak letters up to date
    client.post("/review/grade", json={"word_id": "A:い", "grade": 0}, headers=h)
    assert "い" in client.get("/kana", headers=h).json()["weak"]
    assert client.get("/me", headers=h).json()["kana"]["cards"] == 3


def test_item_states(client, user):
    uid, h = user
    client.post("/kanji/lesson/done", json={"kanji": ["日"]}, headers=h)
    client.post("/review/grade", json={"word_id": "N5-0001", "grade": 2}, headers=h)
    s = userdb.item_states(uid, ["K:日", "N5-0001", "G-N4-001"])
    assert s["K:日"]["in_deck"] and s["K:日"]["state"] == "learning" and s["N5-0001"]["state"] == "known"
    assert s["G-N4-001"] == {"state": "new", "in_deck": False, "due": None, "interval": 0, "reps": 0}


def test_a_new_kind_only_needs_an_entry(client, user, monkeypatch):
    """Room for grammar: one Kind, and the queue, the counts and grading include it"""
    uid, h = user
    point = {"id": "G-N4-001", "pattern": "〜ながら"}
    monkeypatch.setitem(deck.KINDS, "grammar", deck.Kind(
        load=lambda uid, ids: {i: point for i in ids if i == point["id"]},
        face=lambda g, card: {"grammar": g, "seen": card["reps"]}, links=lambda g: []))
    userdb.add_card(uid, point["id"])
    x = next(x for x in client.get("/deck", headers=h).json()["items"] if x["kind"] == "grammar")
    assert x["grammar"]["pattern"] == "〜ながら" and x["seen"] == 0
    r = client.post("/review/grade", json={"word_id": point["id"], "grade": 3}, headers=h).json()
    assert r["interval"] == 8 and "grammar" not in client.get("/me", headers=h).json()["today"]["kinds"]


# ── Old progress ──────────────────────────────────────────────────────────────
@pytest.fixture
def old_user(user):
    """A learner from before the one deck: rows as the old app wrote them"""
    uid, h = user
    day = userdb.today(userdb.get_user(uid))
    iso = lambda n: (day + timedelta(days=n)).isoformat()
    with userdb.conn() as c:
        for ch, step, due, last, lapses, mastered, locked in (
                ("日", 0, 1, None, 0, None, None), ("月", 3, 5, -16, 1, None, None),
                ("木", 4, 30, -30, 0, iso(-30), None), ("山", 5, 0, -120, 0, iso(-200), iso(-120))):
            c.execute("INSERT INTO kanji_cards(user_id, kanji, step, due, learned, last, lapses, mastered, locked) "
                      "VALUES (?,?,?,?,?,?,?,?,?)", (uid, ch, step, iso(due), iso(-300), iso(last) if last else None,
                                                     lapses, mastered, locked))
    return uid, h, iso


def test_old_kanji_keep_due_day_wait_and_mastery(client, old_user):
    uid, h, iso = old_user
    for _ in range(2):                                     # every start may run it: never twice
        with userdb.conn() as c:
            userdb._kanji_into_cards(c)
    have = {k: v for k, v in _cards(uid).items() if v["kind"] == "kanji"}
    assert {k: (v["ivl"], v["due"], v["lapses"]) for k, v in have.items()} == {
        "K:日": (1, iso(1), 0), "K:月": (21, iso(5), 1), "K:木": (60, iso(30), 0), "K:山": (120, iso(0), 0)}
    assert have["K:木"]["mastered"] == iso(-30) and have["K:山"]["locked"] == iso(-120)
    o = client.get("/kanji", headers=h).json()
    assert o["learned"] == 4 and o["mastered"] == 2 and o["locked"] == 1 and o["due"] == 1
    # reviewed since the move: a later start doesn't put the old state back
    client.post("/review/grade", json={"word_id": "K:山", "results": {"meaning": True}}, headers=h)
    with userdb.conn() as c:
        userdb._kanji_into_cards(c)
    assert _cards(uid)["K:山"]["ivl"] == 300
    client.post("/reset", headers=h)                       # and a reset stays a reset
    with userdb.conn() as c:
        userdb._kanji_into_cards(c)
    assert _cards(uid) == {}


def test_old_it_words_keep_their_schedule_and_answers(client, user, monkeypatch):
    uid, h = user
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid))
    v = it_japanese.VOCAB["IT-V-0001"]
    old = userdb.add_my_word(uid, v["term"], v["reading"], v["meaning"])
    mine = userdb.add_my_word(uid, "猫舌", "ねこじた", "can't eat hot food")
    userdb.grade(uid, old["id"], 3)
    with userdb.conn() as c:
        c.execute("INSERT INTO counters(user_id, key, value) VALUES (?,?,?)", (uid, "itword:IT-V-0001", int(old["id"][1:])))
        userdb._it_words_into_cards(c)
    have = _cards(uid)
    assert old["id"] not in have and have["IT-V-0001"]["kind"] == "it" and have["IT-V-0001"]["ivl"] == 8
    assert [w["id"] for w in userdb.my_words(uid)] == [mine["id"]] and mine["id"] in have
    r = client.get("/words/IT-V-0001", headers=h).json()["me"]
    assert r["state"] == "known" and r["answers"] == 1


def test_old_kana_lessons_become_cards_a_few_a_day(client, user):
    uid, h = user
    other = uid + 1
    userdb.ensure_user(other)
    lessons = [L for L in kana.LESSONS if L["kind"] not in ("check", "test")]
    with userdb.conn() as c:
        put = lambda u, k, v: c.execute("INSERT INTO counters(user_id, key, value) VALUES (?,?,?) "
                                        "ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value", (u, k, v))
        for L in lessons:
            put(uid, f"kana:l:{L['id']}", 90)
        put(uid, "kana:l:H2", 20)                          # not passed
        put(uid, "kana:m:あ", 2)
        put(other, "kana:choice", 2); put(other, "kana:l:H1", 90)      # "I can read kana already"
        userdb._kana_into_cards(c)
    have = _cards(uid)
    assert len(have) == len(kana.ITEMS) - 5 and "A:か" not in have and _cards(other) == {}
    day = userdb.today(userdb.get_user(uid))
    assert have["A:あ"]["due"] == (day + timedelta(days=1)).isoformat() and have["A:あ"]["ivl"] == 1
    per_day = {}
    for x in have.values():
        per_day[x["due"]] = per_day.get(x["due"], 0) + 1
    assert min(per_day) > day.isoformat() and max(per_day.values()) <= 10


def test_a_server_starts_on_a_database_from_before_the_deck(tmp_path):
    """The move runs while userdb is being imported, so it is tried the same way: a fresh process"""
    path = tmp_path / "old.sqlite"
    c = sqlite3.connect(path)
    c.executescript("""
        CREATE TABLE cards (user_id INTEGER, word_id TEXT, reps INTEGER DEFAULT 0, ivl REAL DEFAULT 0, ease REAL DEFAULT 2.5,
            due TEXT, lapses INTEGER DEFAULT 0, added TEXT, last_review REAL, PRIMARY KEY (user_id, word_id));
        CREATE TABLE kanji_cards (user_id INTEGER, kanji TEXT, step INTEGER DEFAULT 0, due TEXT, learned TEXT, last TEXT,
            lapses INTEGER DEFAULT 0, mastered TEXT, locked TEXT, PRIMARY KEY (user_id, kanji));
        CREATE TABLE counters (user_id INTEGER, key TEXT, value INTEGER DEFAULT 0, PRIMARY KEY (user_id, key));
        INSERT INTO cards(user_id, word_id, reps, ivl, due) VALUES (5, 'N5-0001', 2, 3, '2026-01-01'), (5, 'U1', 1, 1, '2026-01-01');
        INSERT INTO kanji_cards(user_id, kanji, step, due) VALUES (5, '日', 2, '2026-01-01');
        INSERT INTO counters VALUES (5, 'kana:l:H1', 90), (5, 'itword:IT-V-0001', 1);""")
    c.close()
    env = {k: v for k, v in os.environ.items() if k != "DATABASE_URL"} | {"USER_DB": str(path)}
    for _ in range(2):
        r = subprocess.run([sys.executable, "-c", "import userdb"], cwd=os.path.dirname(os.path.dirname(__file__)),
                           env=env, capture_output=True, text=True)
        assert r.returncode == 0, r.stderr
    c = sqlite3.connect(path)
    got = {r[0]: r[1:] for r in c.execute("SELECT word_id, kind, ivl FROM cards")}
    c.close()
    assert got["N5-0001"] == ("word", 3) and got["IT-V-0001"] == ("it", 1) and got["K:日"] == ("kanji", 7)
    assert sum(k.startswith("A:") for k in got) == 5 and "U1" not in got
