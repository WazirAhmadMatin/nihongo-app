"""Home's daily path: the kanji stop in /me and the quiz on the words met today."""
import vocab


def _n5(n):
    return [w for w in vocab.WORDS if w["level"] == "N5"][:n]


def test_kanji_stop_follows_the_course(client, user):
    _, h = user
    k = client.get("/me", headers=h).json()["kanji"]
    assert k["started"] is False and k["due"] == 0 and k["next"] == "日月木山川"
    client.put("/kanji/plan", json={"plan": 600}, headers=h)
    k = client.get("/me", headers=h).json()["kanji"]
    assert k["started"] and k["lesson_open"] and k["lessons_today"] == 0
    client.post("/kanji/lesson/done", json={"kanji": list("日月木山川")}, headers=h)
    k = client.get("/me", headers=h).json()["kanji"]
    assert k["learned"] == 5 and k["lessons_today"] == 1 and k["next"] == "田人口車門"


def test_today_quiz_uses_the_words_met_today(client, user):
    uid, h = user
    words = _n5(5)
    for w in words:
        client.post("/review/add", json={"word_id": w["id"]}, headers=h)
        client.post("/review/grade", json={"word_id": w["id"], "grade": 2}, headers=h)
    q = client.post("/quiz/start", json={"today": True, "total": 10}, headers=h).json()
    assert q["quiz_total"] == 5
    import userdb
    assert set(userdb.load_quiz(uid)["order"]) == {w["id"] for w in words}


def test_today_quiz_with_few_words_is_the_usual_quiz(client, user):
    _, h = user
    w = _n5(1)[0]
    client.post("/review/add", json={"word_id": w["id"]}, headers=h)
    client.post("/review/grade", json={"word_id": w["id"], "grade": 2}, headers=h)
    q = client.post("/quiz/start", json={"today": True, "total": 10, "level": "N5"}, headers=h).json()
    assert q["quiz_total"] == 10
