"""Level locks: N5 and N4 open; N3–N1 open once 60% of N5 and 70% of N4 words are known."""
import time

import userdb, vocab


def know(uid, level, n, right=True):
    """Record a latest answer for the first n words of a level."""
    ids = [w["id"] for w in vocab.WORDS if w["level"] == level][:n]
    with userdb.conn() as c:
        for i, wid in enumerate(ids):
            c.execute("INSERT INTO reviews (user_id, word_id, ts, day, kind, grade, correct) VALUES (?,?,?,?,?,?,?)",
                      (uid, wid, time.time() + i * 1e-3, "2026-12-09", "quiz:meaning", 0, 1 if right else 0))


def test_new_user_has_n5_and_n4_only(client, locked_user):
    uid, h = locked_user
    lv = client.get("/me", headers=h).json()["levels"]
    assert lv["unlocked"] == ["N5", "N4"]
    assert lv["goals"]["N5"]["goal"] == 60 and lv["goals"]["N4"]["goal"] == 70
    assert lv["goals"]["N5"]["need"] == -(-lv["goals"]["N5"]["total"] * 60 // 100)
    for path, kw in (("/quiz/start", {"json": {"level": "N3", "mode": "meaning", "total": 3}}),):
        r = client.post(path, headers=h, **kw)
        assert r.status_code == 403 and "locked" in r.json()["detail"]
    assert client.get("/words?level=N2", headers=h).status_code == 403
    assert client.put("/me/settings", json={"level": "N1"}, headers=h).status_code == 403
    assert client.put("/me/settings", json={"level": "N5"}, headers=h).status_code == 200
    # "all levels" means the open ones
    words = client.get("/words?search=a&limit=500", headers=h).json()["words"]
    assert words and {w["level"] for w in words} <= {"N5", "N4"}
    client.post("/quiz/start", json={"mode": "meaning", "total": 20}, headers=h)
    assert userdb.load_quiz(uid) and all(vocab.BY_ID[w]["level"] in ("N5", "N4") for w in userdb.load_quiz(uid)["pool"])


def test_passing_n5_and_n4_opens_the_rest_for_good(client, locked_user):
    uid, h = locked_user
    client.get("/me", headers=h)
    g = userdb.levels(uid)["goals"]
    know(uid, "N5", g["N5"]["need"])
    know(uid, "N4", g["N4"]["need"] - 1)
    lv = client.get("/me", headers=h).json()["levels"]
    assert lv["unlocked"] == ["N5", "N4"] and lv["goals"]["N4"]["known"] == g["N4"]["need"] - 1
    know(uid, "N4", g["N4"]["need"])                      # one more N4 word right
    lv = client.get("/me", headers=h).json()["levels"]
    assert lv["unlocked"] == vocab.LEVELS and lv["just_unlocked"]
    assert client.get("/me", headers=h).json()["levels"]["just_unlocked"] is False
    know(uid, "N5", g["N5"]["total"], right=False)          # forgetting words later doesn't lock them again
    assert userdb.levels(uid)["unlocked"] == vocab.LEVELS
    assert client.post("/quiz/start", json={"level": "N1", "mode": "meaning", "total": 3}, headers=h).status_code == 200


def test_a_wrong_latest_answer_does_not_count(client, locked_user):
    uid, h = locked_user
    client.get("/me", headers=h)
    know(uid, "N5", 10)
    know(uid, "N5", 4, right=False)                         # the first 4 were then missed
    assert userdb.levels(uid)["goals"]["N5"]["known"] == 6


def test_levels_already_studied_stay_open(client, locked_user):
    uid, h = locked_user
    client.get("/me", headers=h)
    know(uid, "N2", 1, right=False)                          # studied N2 before the locks existed
    assert userdb.levels(uid)["unlocked"] == ["N5", "N4", "N2"]
