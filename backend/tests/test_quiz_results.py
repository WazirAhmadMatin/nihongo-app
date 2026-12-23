"""Quiz results: missed words can go to tomorrow's flashcards, and the history says which were new."""
from datetime import timedelta
import userdb


def test_missed_words_added_for_tomorrow_keep_today_done(client, user):
    uid, h = user
    assert client.post("/review/add", json={"word_id": "N5-0603", "tomorrow": True}, headers=h).json()["added"]
    assert client.post("/review/add", json={"word_id": "N5-0601"}, headers=h).json()["added"]
    with userdb.conn() as c:
        due = {r["word_id"]: r["due"] for r in c.execute("SELECT word_id, due FROM cards WHERE user_id=?", (uid,))}
    day = userdb.today(userdb.get_user(uid))
    assert str(due["N5-0603"])[:10] == (day + timedelta(days=1)).isoformat()
    assert str(due["N5-0601"])[:10] == day.isoformat()


def test_quiz_history_marks_first_time_words(client, user):
    uid, h = user
    q = client.post("/quiz/start", json={"level": "N5", "total": 5, "mode": "meaning"}, headers=h).json()
    r = client.post("/quiz/answer", json={"answer": "nope", "ms": 900}, headers=h).json()
    assert r["first_time"] is True
    for _ in range(4):
        r = client.post("/quiz/answer", json={"answer": "nope", "ms": 900}, headers=h).json()
    assert r["finished"] and all(x["first_time"] in (True, False) for x in r["summary"]["history"])
    assert r["summary"]["history"][0]["first_time"] is True
