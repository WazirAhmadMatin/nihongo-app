"""The five tabs: Learn's courses, the Words tab's lists, the week in Me, the weekly ranking."""
import grammar
import userdb
import vocab

N5 = [w for w in vocab.WORDS if w["level"] == "N5"]


def test_words_to_fix_and_your_own(client, user):
    uid, h = user
    for w, ok in ((N5[0], True), (N5[1], False), (N5[2], False)):
        userdb.record_quiz(uid, w["id"], ok, "quiz:meaning")
    get = lambda q: [w["id"] for w in client.get(f"/words?{q}", headers=h).json()["words"]]
    assert set(get("mine=1")) == {w["id"] for w in N5[:3]}
    assert set(get("fix=1")) == {N5[1]["id"], N5[2]["id"]}
    userdb.record_quiz(uid, N5[1]["id"], True, "quiz:meaning")          # right this time: fixed
    d = client.get("/words?fix=1&limit=1", headers=h).json()
    assert [w["id"] for w in d["words"]] == [N5[2]["id"]] and d["total"] == 1
    mine = client.post("/mywords", json={"word": "猫舌", "reading": "ねこじた", "meaning": "x"}, headers=h).json()
    assert get("level=MY") == [mine["id"]]


def test_learn_is_the_road(client, user):
    uid, h = user
    userdb.record_quiz(uid, N5[0]["id"], True, "quiz:meaning")
    d = client.get("/learn", headers=h).json()
    assert d["words"] == {"known": 1, "total": len(N5)} and d["level"] == "N5"
    s = client.get("/stats", headers=h).json()
    assert s["road"] == d and next(x for x in s["levels"] if x["level"] == "N5")["known"] == 1


def test_the_week(client, user):
    uid, h = user
    w = client.get("/stats", headers=h).json()["week"]
    assert w == {"days": 0, "answers": 0, "pct": None, "new_words": 0, "hard": []}
    point = grammar.LESSONS[0]["points"][0]
    userdb.grade(uid, N5[0]["id"], 2)
    for _ in range(2):
        userdb.record_quiz(uid, point, False, "quiz:grammar")
    userdb.record_quiz(uid, N5[1]["id"], False, "quiz:meaning")
    with userdb.conn() as c:                                            # eight days ago: not this week
        c.execute("INSERT INTO activity(user_id, day, reviews, correct, new_words) VALUES (?, '2020-01-01', 50, 50, 9)", (uid,))
    w = client.get("/stats", headers=h).json()["week"]
    assert (w["days"], w["answers"], w["pct"], w["new_words"]) == (1, 4, 25, 1)
    assert [(x["id"], x["kind"]) for x in w["hard"]] == [(point, "grammar"), (N5[1]["id"], "word")]


def test_a_hidden_learner_leaves_no_gap_in_the_ranking(client, user):
    uid, h = user
    top, low = uid + 500_001, uid + 500_002
    for u, n, name in ((top, 9_000_002, "A"), (uid, 9_000_001, None), (low, 9_000_000, "B")):
        userdb.ensure_user(u, "x")
        if name:
            userdb.update_settings(u, public_name=name)
        with userdb.conn() as c:
            c.execute("INSERT INTO activity(user_id, day, reviews, correct, new_words) VALUES (?,?,?,0,0)",
                      (u, userdb.date.today().isoformat(), n))
    b = client.get("/leaderboard", headers=h).json()
    assert [(e["name"], e["rank"]) for e in b["board"][:2]] == [("A", 1), ("B", 2)] and not b["me"]["public"]


def test_letting_the_bot_write(client, user):
    uid, h = user
    assert not userdb.get_user(uid)["chat_id"]
    client.post("/events", json={"name": "can_write"}, headers=h)
    assert userdb.get_user(uid)["chat_id"] == uid                       # reminders can reach them now
