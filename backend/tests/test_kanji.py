"""Kanji section: data, lessons, reviews and mastery, quizzes."""
import os
import time
from datetime import date, timedelta

import pytest

import kanji
import userdb

FRONT = os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "public", "kanji")


def test_data_covers_every_kanji_in_the_app():
    assert len(kanji.ORDER) == len(kanji.K) == 1762
    for ch, d in kanji.K.items():
        assert d["kw"] and d["fa"] and d["story"], ch
        assert os.path.exists(os.path.join(FRONT, f"{kanji.hex_of(ch)}.json")), ch
    # lessons follow the book order (45 units, 499 kanji; 々 is a mark), then N5–N3, then the most used N2
    assert "".join(kanji.ORDER[:10]) == "日月木山川田人口車門" and kanji.ORDER[498] == "課"
    assert [kanji.K[c]["unit"] for c in kanji.ORDER[:499]] == sorted(kanji.K[c]["unit"] for c in kanji.ORDER[:499])
    assert not any("unit" in kanji.K[c] for c in kanji.ORDER[499:])
    rest = kanji.ORDER[499:700]
    assert {kanji.K[c]["lv"] for c in kanji.ORDER[:700]} >= {"N5", "N4", "N3"}
    assert all(kanji.K[c]["lv"] in ("N5", "N4", "N3", "N2") for c in rest)
    assert all(c in kanji.ORDER[:700] for c in kanji.ORDER if kanji.K[c]["lv"] in ("N5", "N4", "N3"))


def test_detail_groups_words_by_reading(client, user):
    _, h = user
    d = client.get("/kanji/k/休", headers=h).json()
    assert d["kw"] == "rest" and d["strokes"] == 6 and "キュウ" in d["on"]
    assert [p["part"] for p in d["parts"]] == ["亻", "木"]
    kinds = {g["kind"] for g in d["by_reading"]}
    assert kinds == {"on", "kun"} and len(d["words"]) >= 10
    assert d["state"] == "new"
    assert client.get("/kanji/k/x", headers=h).status_code == 404


def test_plan_lesson_and_overview(client, user):
    _, h = user
    o = client.get("/kanji", headers=h).json()
    assert o["plan"] is None and o["learned"] == 0 and len(o["next"]) == 5
    assert client.put("/kanji/plan", json={"plan": 650}, headers=h).status_code == 400
    o = client.put("/kanji/plan", json={"plan": 700}, headers=h).json()
    assert o["plan"] == 700 and o["pace"]["day"] == 1
    les = client.get("/kanji/lesson", headers=h).json()
    chars = [k["kanji"] for k in les["kanji"]]
    assert chars == kanji.ORDER[:5] and les["quiz"]
    assert all(k["words"] is not None and k["check"]["choices"] for k in les["kanji"])
    r = client.post("/kanji/lesson/done", json={"kanji": chars}, headers=h).json()
    assert r["added"] == 5 and r["overview"]["learned"] == 5
    assert r["overview"]["states"][:5] == "11111"
    # the week strip counts today's 5 new kanji; the journey lists the book units
    wk = r["overview"]["week"]
    assert len(wk["days"]) == 7 and wk["days"][-1]["learned"] == 5 and wk["learned"] == 5 and wk["reviewed"] == 0
    units = r["overview"]["units"]
    assert units[0] == [1, 0, 10] and len(units) == 45 and sum(u[2] for u in units) == 499
    # two lessons a day at most
    les2 = client.get("/kanji/lesson", headers=h).json()
    client.post("/kanji/lesson/done", json={"kanji": [k["kanji"] for k in les2["kanji"]]}, headers=h)
    assert client.get("/kanji/lesson", headers=h).json()["blocked"] == "today"
    assert client.post("/kanji/lesson/done", json={"kanji": kanji.ORDER[10:15]}, headers=h).status_code == 429


def _age(uid, ch, days):
    """Move a card back in time, as if its wait and `days` more had passed."""
    with userdb.conn() as c:
        ivl = userdb._card(c, uid, f"K:{ch}")["interval"]
        r = c.execute("SELECT due, added FROM cards WHERE user_id=? AND word_id=?", (uid, f"K:{ch}")).fetchone()
        due = kanji._today(uid) - timedelta(days=days)
        added = date.fromisoformat(r["added"]) - (date.fromisoformat(r["due"]) - due)
        c.execute("UPDATE cards SET due=?, added=?, last_review=? WHERE user_id=? AND word_id=?",
                  (due.isoformat(), added.isoformat(), time.time() - 86400 * (ivl + days), uid, f"K:{ch}"))


def test_reviews_mastery_and_a_miss(client, user):
    uid, h = user
    ch = kanji.ORDER[0]
    client.post("/kanji/lesson/done", json={"kanji": [ch]}, headers=h)
    assert client.get("/kanji/review", headers=h).json()["due"] == 0
    steps, waits = [], []
    for i in range(4):
        _age(uid, ch, 0)
        q = client.get("/kanji/review", headers=h).json()
        item = q["items"][0]
        types = {x["type"] for x in item["questions"]}
        assert "meaning" in types
        assert ("write" in types) == (i != 1)      # the first review, and the ones that can master or lock it
        results = {"meaning": True, "reading": True, "word": True}
        if "write" in types:
            results["write"] = True
        r = client.post("/kanji/review/grade", json={"kanji": ch, "results": results}, headers=h).json()
        steps.append(r["became"]); waits.append(r["interval"])
    assert steps == [None, None, "mastered", "locked"]         # not before 21 days after the lesson
    assert waits == sorted(waits) and waits[1] < kanji.LOCK_DAYS <= waits[3]
    o = client.get("/kanji", headers=h).json()
    assert o["mastered"] == 1 and o["locked"] == 1
    _age(uid, ch, 0)                                       # nothing left to earn: no writing
    q = client.get("/kanji/review", headers=h).json()["items"][0]["questions"]
    assert "write" not in {x["type"] for x in q}
    # a miss: back to the start, mastery has to be earned again
    _age(uid, ch, 0)
    r = client.post("/kanji/review/grade", json={"kanji": ch, "results": {"meaning": False}}, headers=h).json()
    assert not r["passed"] and r["interval"] == 0
    assert client.get("/kanji", headers=h).json()["mastered"] == 0


def test_writing_is_needed_to_master(client, user):
    uid, h = user
    ch = kanji.ORDER[1]
    client.post("/kanji/lesson/done", json={"kanji": [ch]}, headers=h)
    with userdb.conn() as c:
        c.execute("UPDATE cards SET ivl=21, stability=21, difficulty=5, reps=4, added='2020-01-01' WHERE user_id=? AND word_id=?", (uid, f"K:{ch}"))
    _age(uid, ch, 0)
    r = client.post("/kanji/review/grade", json={"kanji": ch, "results": {"meaning": True}}, headers=h).json()
    assert not r["passed"] and r["became"] is None


def test_backlog_pauses_new_lessons(client, user):
    uid, h = user
    with userdb.conn() as c:
        for ch in kanji.ORDER[:kanji.BACKLOG + 1]:
            c.execute("INSERT INTO cards(user_id, word_id, kind, reps, ivl, due, added) VALUES (?,?,'kanji',1,1,?,?)",
                      (uid, f"K:{ch}", "2000-01-01", "2000-01-01"))
    assert client.get("/kanji/lesson", headers=h).json()["blocked"] == "backlog"


@pytest.mark.parametrize("section", list(kanji.SECTIONS))
def test_quiz_sections(client, user, section):
    _, h = user
    q = client.post("/kanji/quiz", json={"section": section, "scope": "N5", "count": 10}, headers=h).json()
    assert len(q["questions"]) >= (2 if section == "match" else 5)
    assert q["practice"] == (section in kanji.PRACTICE)
    for x in q["questions"]:
        if "choices" in x:
            assert 0 <= x["answer"] < len(x["choices"]) and len(set(map(str, x["choices"]))) == len(x["choices"])
    if section == "onyomi":
        assert all(x.get("kind", "on") == "on" for x in q["questions"])


def test_jlpt_reading_question_has_close_wrong_readings():
    for _ in range(20):
        q = kanji._q_jlpt_reading("休")
        if q:
            break
    assert q and q["target"] in ("休み", "休む", "休日", "休憩") or q["pre"] + q["target"] + q["post"]
    assert q["choices"][q["answer"]] == userdb.vocab.BY_ID[q["word"]["id"]]["reading"]


def test_quiz_answer_costs_a_heart_and_finish_records_level_test(client, user):
    _, h = user
    before = client.get("/me", headers=h).json()["hearts"]["hearts"]
    after = client.post("/kanji/quiz/answer", json={"correct": False}, headers=h).json()["hearts"]["hearts"]
    assert after == before - 1
    r = client.post("/kanji/quiz/finish", json={"section": "mixed", "scope": "N5", "correct": 17, "total": 20},
                    headers=h).json()
    assert r["test"]["passed"] and r["test"]["best"] == 85 and r["paw_earned"] > 0
    o = client.get("/kanji", headers=h).json()
    assert [lv["test"] for lv in o["levels"] if lv["level"] == "N5"] == [85]


def test_a_test_that_ends_early_counts_every_question(client, user):
    """Time or hearts ran out after 10 of 20: ten right is half, not 100%"""
    _, h = user
    done = lambda **k: client.post("/kanji/quiz/finish", json={"section": "mixed", "scope": "N5", "total": 20, **k}, headers=h).json()
    studied = lambda: sum(d["reviews"] for d in client.get("/stats", headers=h).json()["heatmap"])
    r = done(correct=0, answered=0)                              # nothing answered: not a try, not study
    assert r["pct"] == 0 and r["paw_earned"] == 0 and studied() == 0
    tests = lambda: [lv["test"] for lv in client.get("/kanji", headers=h).json()["levels"] if lv["level"] == "N5"]
    assert tests() == [None]
    r = done(correct=10, answered=10)
    assert (r["pct"], r["correct"], r["total"], r["test"]["passed"]) == (50, 10, 20, False)
    assert studied() == 10 and tests() == [50]


def test_a_wrong_scope_does_not_break_the_kanji_page(client, user):
    _, h = user
    for scope in ("m", "mzz", "m²"):
        r = client.post("/kanji/quiz/finish", json={"section": "mixed", "scope": scope, "correct": 9, "total": 10}, headers=h)
        assert r.status_code == 200 and r.json()["test"] is None
    assert client.get("/kanji", headers=h).status_code == 200


def test_unknown_quiz_and_empty_learned(client, user):
    _, h = user
    assert client.post("/kanji/quiz", json={"section": "nope"}, headers=h).status_code == 400
    assert client.post("/kanji/quiz", json={"section": "mixed", "scope": "m100"}, headers=h).status_code == 400
    assert client.post("/kanji/quiz", json={"section": "mixed", "scope": "learned"}, headers=h).json()["empty"]


def test_bot_kanji_command_and_single_kanji_lookup(client, user):
    from test_bot import replies_to, update
    uid, _ = user
    texts = [p["text"] for ep, p in replies_to(client, update(501, "/kanji 休", uid)) if ep == "sendMessage"]
    assert "休" in texts[0] and "キュウ" in texts[0] and "休み" in texts[0]
    texts = [p["text"] for ep, p in replies_to(client, update(502, "/kanji", uid)) if ep == "sendMessage"]
    assert "Learned" in texts[0]
    texts = [p["text"] for ep, p in replies_to(client, update(503, "休", uid)) if ep == "sendMessage"]
    assert "キュウ" in texts[0]


def test_kanji_reminder_once_a_day(client, user):
    import main
    uid, h = user
    client.post("/kanji/lesson/done", json={"kanji": kanji.ORDER[:5]}, headers=h)
    _age(uid, kanji.ORDER[0], 1)
    with userdb.conn() as c:
        c.execute("UPDATE users SET reminder_time='00:00' WHERE user_id=?", (uid,))
    u = userdb.get_user(uid)
    kinds = [k for k, _ in main.due_reminders(u)]
    assert "deck_due" in kinds
    assert "deck_due" not in [k for k, _ in main.due_reminders(u)]


def test_practice_questions_are_sound():
    for ch in ("休", "日", "語", "持"):
        q = kanji._q_look_alike(ch)
        assert q and q["choices"][q["answer"]] == ch and len(q["choices"]) >= 3
        b = kanji._q_build(ch)
        if b:
            assert "".join(b["target"]) == b["word"]["kanji"] and set(b["target"]) <= set(b["tiles"])
            assert ch in b["target"] and len(b["tiles"]) > len(b["target"])
    m = kanji._q_match(["一", "二", "三", "四"])
    assert sorted(m["order"]) == sorted(p["kanji"] for p in m["pairs"]) and len(m["pairs"]) == 4


def test_weak_scope_and_flashcards(client, user):
    uid, h = user
    assert client.post("/kanji/quiz", json={"section": "speed", "scope": "weak"}, headers=h).json()["empty"]
    client.put("/kanji/plan", json={"plan": 600}, headers=h)
    chars = [x["kanji"] for x in client.get("/kanji/lesson", headers=h).json()["kanji"]]
    client.post("/kanji/lesson/done", json={"kanji": chars}, headers=h)
    with userdb.conn() as c:
        c.execute("UPDATE cards SET lapses=3, ivl=1 WHERE user_id=? AND word_id=?", (uid, f"K:{chars[1]}"))
        c.execute("UPDATE cards SET ivl=21 WHERE user_id=? AND word_id<>?", (uid, f"K:{chars[1]}"))
    assert kanji._pool(uid, "weak") == [chars[1]]
    cards = client.get("/kanji/cards?scope=learned&count=5", headers=h).json()["cards"]
    assert sorted(c["kanji"] for c in cards) == sorted(chars)
    assert all(c["kw"] and "on" in c and "words" in c for c in cards)
    assert client.get("/kanji/cards?scope=zzz", headers=h).status_code == 400


def test_one_right_answer_when_kanji_mean_the_same():
    assert kanji.same_meaning("寒", "冷") and kanji.same_meaning("車", "械")        # cold; ماشین
    assert not kanji.same_meaning("日", "月")
    for ch in "寒冷暖温夕晩歴史尊敬車械":
        for _ in range(5):
            q = kanji._q_meaning(ch)
            shown = [c["kanji"] for c in q["choices"]]
            assert len(shown) == 4 and not any(kanji.same_meaning(a, b) for a in shown for b in shown if a != b)
            for q in (kanji._q_kanji_for_meaning(ch), kanji._q_look_alike(ch)):
                assert not q or not any(kanji.same_meaning(ch, c) for c in q["choices"] if c != ch)
    board = [p["kanji"] for p in kanji._q_match(list("寒冷暖温夕晩歴史"))["pairs"]]
    assert board == list("寒暖夕歴")
    assert kanji._q_match(list("寒冷暖温")) is None


def test_words_of_a_kanji_contain_it_and_options_are_not_also_right():
    assert all(ch in w["kanji"] for ch in kanji.ORDER for w in kanji.words_of(ch))
    dinner = next(w for w in kanji.words_of("飯") if w["kanji"] == "夕飯")
    assert kanji._also_right("夕食", dinner) and not kanji._also_right("昼食", dinner)


def test_a_lesson_sent_again_after_a_lost_answer(client, user):
    _, h = user
    done = lambda chars: client.post("/kanji/lesson/done", json={"kanji": chars}, headers=h)
    first, second = kanji.ORDER[:5], kanji.ORDER[5:10]
    assert done(first).json()["added"] == 5 and done(second).json()["added"] == 5
    again = done(second)                                   # the day's two lessons are used up, but this one is saved
    assert again.status_code == 200 and again.json()["added"] == 5
    assert again.json()["overview"]["learned"] == 10 and again.json()["overview"]["lessons_today"] == 2
    assert done(kanji.ORDER[10:15]).status_code == 429
