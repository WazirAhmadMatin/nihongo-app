"""The one-time move of stored quiz text from the old (Dari-mixed) Persian to Iranian Persian."""
import json

import userdb


def test_old_persian_in_stored_quizzes_is_rewritten():
    uid = 424242
    old_q = {"questions": [{"choices": [{"text": "بیمارستان، شفاخانه", "correct": True},
                                         {"text": "سیب‌زمینی، کچالو", "correct": False}],
                            "why": "«گربه، پشک» معنی ねこ است."}]}
    userdb.save_quiz(uid, old_q)
    with userdb.conn() as c:
        c.execute("INSERT INTO last_choices(user_id, word_id, mode, data) VALUES (?,?,?,?) "
                  "ON CONFLICT(user_id, word_id, mode) DO UPDATE SET data=excluded.data",
                  (uid, "N5-0208", "meaning", json.dumps({"pos": 1, "wrong": ["موز، کیله"]}, ensure_ascii=False)))
        c.execute("DELETE FROM counters WHERE user_id=-1 AND key='migrate:fa_iran'")
    userdb.init()
    q = userdb.load_quiz(uid)
    assert [ch["text"] for ch in q["questions"][0]["choices"]] == ["بیمارستان", "سیب‌زمینی"]
    assert q["questions"][0]["why"] == "«گربه» معنی ねこ است."
    assert userdb.last_choices(uid, "N5-0208", "meaning")["wrong"] == ["موز"]
    # runs once: a second init changes nothing and keeps the marker
    userdb.save_quiz(uid, old_q)
    userdb.init()
    assert userdb.load_quiz(uid)["questions"][0]["choices"][0]["text"] == "بیمارستان، شفاخانه"
    userdb.delete_quiz(uid)
