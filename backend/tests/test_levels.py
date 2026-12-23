"""Level ladder: N5 open; three of a level's four medals open the next level."""
import time

import rewards, userdb, vocab


def know(uid, level, n, right=True):
    ids = [w["id"] for w in vocab.WORDS if w["level"] == level][:n]
    with userdb.conn() as c:
        for i, wid in enumerate(ids):
            c.execute("INSERT INTO reviews (user_id, word_id, ts, day, kind, grade, correct) VALUES (?,?,?,?,?,?,?)",
                      (uid, wid, time.time() + i * 1e-3, "2026-12-09", "quiz:meaning", 0, 1 if right else 0))


def quiz(client, h, uid, level, mode, total=10, right=None):
    """Play a quiz at a level, `right` answers right (all if None)."""
    client.post("/quiz/start", json={"level": level, "mode": mode, "total": total}, headers=h)
    right = total if right is None else right
    for i in range(total):
        s = userdb.load_quiz(uid)
        ans = next(c["text"] for c in s["current"]["choices"] if c["correct"]) if i < right else "nope"
        d = client.post("/quiz/answer", json={"answer": ans}, headers=h).json()
    return d


def test_new_user_starts_at_n5_only(client, locked_user):
    uid, h = locked_user
    me = client.get("/me", headers=h).json()
    assert me["user"]["level"] == "N5"
    lv = me["levels"]
    assert lv["unlocked"] == ["N5"] and lv["next"] == "N4" and lv["current"] == "N5" and lv["need"] == 3
    r = client.post("/quiz/start", json={"level": "N4", "mode": "meaning", "total": 3}, headers=h)
    assert r.status_code == 403 and "locked" in r.json()["detail"]
    assert client.get("/words?level=N4", headers=h).status_code == 403
    assert client.put("/me/settings", json={"level": "N4"}, headers=h).status_code == 403
    words = client.get("/words?search=a&limit=500", headers=h).json()["words"]
    assert words and {w["level"] for w in words} == {"N5"}


def test_three_n5_medals_open_n4_then_n4_medals_open_n3(client, locked_user):
    uid, h = locked_user
    client.get("/me", headers=h)
    for mode in ("meaning", "reverse", "cloze"):          # 3 quizzes at 80%+, in 3 quiz types: Ace + All-Rounder
        d = quiz(client, h, uid, "N5", mode)
    got = {b["id"] for b in d["new_badges"]}
    assert {"n5_ace", "n5_allround"} <= got
    assert userdb.levels(uid)["unlocked"] == ["N5"]          # two medals: not yet
    d = quiz(client, h, uid, "N5", "meaning", total=20)       # 90%+ in 20 questions: N5 Graduate
    assert "grad_n5" in {b["id"] for b in d["new_badges"]}
    lv = client.get("/me", headers=h).json()["levels"]
    assert lv["unlocked"] == ["N5", "N4"] and lv["just_unlocked"] == "N4" and lv["next"] == "N3"
    assert client.get("/me", headers=h).json()["levels"]["just_unlocked"] is None
    # N4 Word Hunter: know 30% of the N4 words
    know(uid, "N4", -(-rewards.LEVEL_SIZE["N4"] * 30 // 100))
    for mode in ("meaning", "reverse", "reading"):
        quiz(client, h, uid, "N4", mode)
    assert userdb.levels(uid)["unlocked"] == ["N5", "N4", "N3"]
    shelf = client.get("/badges", headers=h).json()
    assert shelf["catalog"]["n4_words"]["family"] == "path"
    assert shelf["progress"]["n3_ace"] == {"value": 0, "goal": 3}


def test_a_low_score_or_another_level_does_not_count(client, locked_user):
    uid, h = locked_user
    client.get("/me", headers=h)
    for mode in ("meaning", "reverse", "cloze"):
        quiz(client, h, uid, "N5", mode, right=6)             # 60%: no Ace, no All-Rounder
    owned = userdb.levels(uid)["path"]["N5"]
    assert owned == []


def test_always_a_ladder_never_gaps(client, locked_user):
    uid, h = locked_user
    client.get("/me", headers=h)
    know(uid, "N3", 5)                                       # answers at N3 and N1 (old tests, a bot poll…)
    know(uid, "N1", 5)
    with userdb.conn() as c:                                 # and a level saved before the ladder, with a gap
        c.execute("UPDATE users SET level='N3', unlocked='N4,N2' WHERE user_id=?", (uid,))
    me = client.get("/me", headers=h).json()
    assert me["levels"]["unlocked"] == ["N5", "N4"]          # N4 kept; N2 can't open over a locked N3
    assert me["user"]["level"] == "N4"                       # the saved level moved down to the top open one
    assert me["levels"]["next"] == "N3" and me["levels"]["current"] == "N4"
    assert client.post("/quiz/start", json={"level": "N1", "mode": "meaning", "total": 5}, headers=h).status_code == 403
    client.post("/quiz/start", json={"mode": "meaning", "total": 50}, headers=h)    # mixed: only N5 and N4
    assert {vocab.BY_ID[w]["level"] for w in userdb.load_quiz(uid)["pool"]} == {"N5", "N4"}


# ── Every way into a locked level is closed ───────────────────────────────────
def first(level):
    return next(w for w in vocab.WORDS if w["level"] == level)


def test_no_door_into_a_locked_level(client, locked_user):
    uid, h = locked_user
    client.get("/me", headers=h)
    locked = ("N4", "N3", "N2", "N1")
    for lv in locked:
        for body in ({"level": lv, "mode": "meaning"},                       # a plain quiz
                     {"level": lv, "mode": "reading", "topic": 1},           # a topic of that level
                     {"level": lv, "mode": "meaning", "missed_only": True},  # missed words of that level
                     {"level": lv, "mode": "cloze", "time_limit": 5}):
            r = client.post("/quiz/start", json={**body, "total": 5}, headers=h)
            assert r.status_code == 403, (lv, body, r.text)
        assert client.get(f"/words?level={lv}", headers=h).status_code == 403
        assert client.get(f"/words?level={lv.lower()}", headers=h).status_code == 403    # any spelling
        assert client.put("/me/settings", json={"level": lv}, headers=h).status_code == 403
        assert client.post("/review/add", json={"word_id": first(lv)["id"]}, headers=h).status_code == 403
    # the Final Trial is N1: locked too
    assert client.post("/quiz/start", json={"trial": True, "mode": "meaning"}, headers=h).status_code in (400, 403)
    # what is open still works
    assert client.post("/review/add", json={"word_id": first("N5")["id"]}, headers=h).status_code == 200
    # "every level mixed", searches and missed words only ever use open levels
    client.post("/quiz/start", json={"mode": "meaning", "total": 30}, headers=h)
    assert {vocab.BY_ID[w]["level"] for w in userdb.load_quiz(uid)["pool"]} == {"N5"}
    for q in ("a", "e", "taberu", "食"):
        assert {w["level"] for w in client.get(f"/words?search={q}&limit=500", headers=h).json()["words"]} <= {"N5"}
    # nothing of a locked level reached the study record, so nothing opened by the back door
    with userdb.conn() as c:
        levels = {vocab.BY_ID[r[0]]["level"] for r in c.execute("SELECT word_id FROM reviews WHERE user_id=?", (uid,))
                  if r[0] in vocab.BY_ID}
    assert levels <= {"N5"} and userdb.levels(uid)["unlocked"] == ["N5"]
    me = client.get("/me", headers=h).json()
    assert me["user"]["level"] == "N5" and me["levels"]["unlocked"] == ["N5"]


def test_new_review_words_and_bot_stay_on_open_levels(client, locked_user):
    uid, h = locked_user
    client.get("/me", headers=h)
    items = client.get("/review/queue?limit=40", headers=h).json()["items"]
    assert items and {i["word"]["level"] for i in items} == {"N5"}
    import bot
    from test_bot import update, replies_to
    text = replies_to(client, update(9101, "/level N3", uid))
    assert "🔒" in str(text) and userdb.get_user(uid)["level"] == "N5"


def test_opening_a_level_opens_only_the_next_one(client, locked_user):
    uid, h = locked_user
    client.get("/me", headers=h)
    with userdb.conn() as c:                                    # the four N5 medals
        for m in ("n5_words", "n5_ace", "n5_allround", "grad_n5"):
            c.execute("INSERT INTO badges(user_id, badge_id, level, earned_at) VALUES (?,?,1,?)", (uid, m, time.time()))
    lv = client.get("/me", headers=h).json()["levels"]
    assert lv["unlocked"] == ["N5", "N4"] and lv["next"] == "N3"
    assert client.post("/quiz/start", json={"level": "N4", "mode": "meaning", "total": 5}, headers=h).status_code == 200
    assert client.post("/quiz/start", json={"level": "N3", "mode": "meaning", "total": 5}, headers=h).status_code == 403
    assert client.put("/me/settings", json={"level": "N4"}, headers=h).status_code == 200
    with userdb.conn() as c:                                    # losing a medal record later doesn't lock it again
        c.execute("DELETE FROM badges WHERE user_id=? AND badge_id='n5_ace'", (uid,))
    assert userdb.levels(uid)["unlocked"] == ["N5", "N4"]


def play_test(client, h, uid, level, right=None):
    """Take the jump-ahead test for a level, `right` answers right (all if None)."""
    r = client.post("/quiz/start", json={"test": level, "mode": "meaning"}, headers=h)
    assert r.status_code == 200, r.text
    total = userdb.load_quiz(uid)["total"]
    right = total if right is None else right
    for i in range(total):
        s = userdb.load_quiz(uid)
        ans = next(c["text"] for c in s["current"]["choices"] if c["correct"]) if i < right else "nope"
        d = client.post("/quiz/answer", json={"answer": ans}, headers=h).json()
    return d


def test_jump_ahead_test_opens_the_level_and_those_under_it(client, locked_user):
    uid, h = locked_user
    lv = client.get("/me", headers=h).json()["levels"]
    assert lv["test"] == {"questions": 20, "pct": 85, "tried_today": []}
    client.post("/quiz/start", json={"test": "N3", "mode": "meaning"}, headers=h)
    q = userdb.load_quiz(uid)
    levels = [vocab.BY_ID[w]["level"] for w in q["order"]]
    assert q["total"] == 20 and set(levels) == {"N5", "N4"} and levels.count("N4") == 10
    assert len(set(q["modes"])) == 4 and len(set(q["order"])) == 20      # mixed types, no word twice
    client.post("/quiz/stop", headers=h)
    userdb.delete_quiz(uid)
    with userdb.conn() as c:                                   # a fresh try for the real run below
        c.execute("DELETE FROM counters WHERE user_id=? AND key='place:N3'", (uid,))
    hearts = userdb.hearts(uid)["hearts"]
    d = play_test(client, h, uid, "N3", right=17)              # 85%: passes
    assert d["test"] == {"level": "N3", "passed": True, "pct": 85, "need": 85}
    assert userdb.hearts(uid)["hearts"] == hearts             # no hearts lost
    me = client.get("/me", headers=h).json()
    assert me["levels"]["unlocked"] == ["N5", "N4", "N3"] and me["user"]["level"] == "N3"
    assert me["levels"]["next"] == "N2"
    assert not any(b["id"].startswith(("n5_", "n4_", "grad_")) for b in d["new_badges"])    # no medals from a test


def test_jump_ahead_test_fails_below_85_and_is_once_a_day(client, locked_user):
    uid, h = locked_user
    client.get("/me", headers=h)
    d = play_test(client, h, uid, "N4", right=16)              # 80%: not enough
    assert d["test"]["passed"] is False and userdb.levels(uid)["unlocked"] == ["N5"]
    assert userdb.levels(uid)["test"]["tried_today"] == ["N4"]
    r = client.post("/quiz/start", json={"test": "N4", "mode": "meaning"}, headers=h)
    assert r.status_code == 400 and "tomorrow" in r.json()["detail"]
    assert client.post("/quiz/start", json={"test": "N5", "mode": "meaning"}, headers=h).status_code == 400
    with userdb.conn() as c:                                   # the next day: a new try
        c.execute("UPDATE counters SET value=value-1 WHERE user_id=? AND key='place:N4'", (uid,))
    assert userdb.levels(uid)["test"]["tried_today"] == []
    assert client.post("/quiz/start", json={"test": "N4", "mode": "meaning"}, headers=h).status_code == 200


def test_jump_ahead_test_needs_no_hearts(client, locked_user):
    uid, h = locked_user
    client.get("/me", headers=h)
    userdb.change_hearts(uid, -userdb.hearts(uid)["hearts"])
    assert client.post("/quiz/start", json={"level": "N5", "mode": "meaning"}, headers=h).status_code == 403
    assert client.post("/quiz/start", json={"test": "N4", "mode": "meaning"}, headers=h).status_code == 200


def test_kanji_lessons_bring_words_of_the_next_level(client, locked_user):
    import kanji
    uid, h = locked_user
    client.get("/me", headers=h)
    # a kanji whose easiest app word is N4, and one whose easiest is N3
    first = lambda lv: next(ch for ch in kanji.ORDER if (ws := kanji.words_of(ch)) and ws[0]["level"] == lv)
    n4, n3 = first("N4"), first("N3")
    r = client.post("/kanji/lesson/done", json={"kanji": [n4, n3]}, headers=h).json()
    with userdb.conn() as c:
        levels = {vocab.BY_ID[x[0]]["level"] for x in c.execute("SELECT word_id FROM cards WHERE user_id=? AND kind='word'", (uid,))}
    assert kanji.words_of(n4)[0]["kanji"] in r["words_added"]       # the next level's word came along
    assert "N4" in levels and "N3" not in levels                     # but nothing from further up
