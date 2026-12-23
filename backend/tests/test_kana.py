"""The hiragana and katakana course: content, the first question, lessons, tests and the bot."""
import os

import kana
import userdb
from conftest import TG_CALLS
from test_bot import hook, update

FRONT = os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "public", "kanji")
HIRAGANA = set("あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよわをんらりるれろ"
               "がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ")
KATAKANA = {chr(ord(c) + 0x60) for c in HIRAGANA}


def test_content_is_complete():
    items = [it for L in kana.LESSONS for it in L["items"]]
    singles = {it["k"] for it in items}
    assert HIRAGANA <= singles and KATAKANA <= singles
    for L in kana.LESSONS:
        assert L["title"]["en"] and L["title"]["fa"] and L["intro"]["en"] and L["intro"]["fa"], L["id"]
        assert L["kind"] in ("learn", "marks", "combo", "extra", "check", "test")
        if L["kind"] in ("check", "test"):
            assert L["from"] and not L["items"]
        for it in L["items"]:
            assert it["r"] and it["word"]["w"] and it["word"]["en"] and it["word"]["fa"], it["k"]
            if L["kind"] == "learn":
                assert it["hook"]["en"] and it["hook"]["fa"] and it["fa"], it["k"]
                assert it.get("write") and os.path.exists(os.path.join(FRONT, f"{ord(it['k']):05x}.json")), it["k"]
            if L["kind"] == "marks":
                assert it["base"] and it["mark"] in "゛゜", it["k"]
            # the example word uses the kana it teaches (rare kana and particles are explained in a note)
            assert L["kind"] == "extra" or it.get("rare") or it["k"] in it["word"]["w"] or it.get("note"), it["k"]
    assert [L["id"] for L in kana.LESSONS][:6] == ["H1", "H2", "H3", "H4", "H5", "C1"]
    assert kana.BY_ID["HT"]["from"][-1] == "H13" and kana.BY_ID["C2"]["from"] == ["K1", "K2", "K3", "K4", "K5"]


def test_new_user_is_asked_once(client, locked_user):
    _, h = locked_user
    me = client.get("/me", headers=h).json()
    assert me["kana"]["ask"] is True and me["kana"]["first"] is False
    assert client.post("/kana/choice", json={"choice": "maybe"}, headers=h).status_code == 400
    s = client.post("/kana/choice", json={"choice": "yes"}, headers=h).json()
    assert s["ask"] is False and s["first"] is True and s["next"]["id"] == "H1"
    me = client.get("/me", headers=h).json()
    assert me["kana"]["first"] is True and me["kana"]["choice"] == "yes"
    # "later" keeps the course but stops it coming first
    s = client.post("/kana/choice", json={"choice": "later"}, headers=h).json()
    assert s["ask"] is False and s["first"] is False


def test_people_who_already_study_are_not_asked(client, user):
    uid, h = user
    w = client.get("/review/queue", headers=h).json()["items"][0]["word"]
    client.post("/review/grade", json={"word_id": w["id"], "grade": 3}, headers=h)
    assert client.get("/me", headers=h).json()["kana"]["ask"] is False


def test_lessons_open_one_by_one_and_tests_skip_ahead(client, locked_user):
    _, h = locked_user
    o = client.get("/kana", headers=h).json()
    assert len(o["lessons"]) == len(kana.LESSONS) and o["done"] == []
    assert "H1" in o["open"] and "H2" not in o["open"] and "HT" in o["open"] and "K1" not in o["open"]
    r = client.post("/kana/finish", json={"lesson": "H1", "correct": 7, "total": 10, "missed": ["あ", "x"],
                                          "right": ["い"]}, headers=h).json()
    assert r["passed"] and r["newly"] == ["H1"] and r["paw_earned"] == kana.PAW["learn"]
    o = client.get("/kana", headers=h).json()
    assert "H2" in o["open"] and o["weak"] == ["あ"] and set(o["learned"]) == set("あいうえお")
    # the same lesson again pays nothing more; right answers take a kana off the weak list
    r = client.post("/kana/finish", json={"lesson": "H1", "correct": 10, "total": 10, "right": ["あ"]}, headers=h).json()
    assert r["paw_earned"] == 0 and client.get("/kana", headers=h).json()["weak"] == []
    # a lesson needs LEARN_PASS %, a checkpoint PASS %
    assert not client.post("/kana/finish", json={"lesson": "H2", "correct": 2, "total": 10}, headers=h).json()["passed"]
    assert not client.post("/kana/finish", json={"lesson": "C1", "correct": 5, "total": 10}, headers=h).json()["passed"]
    # passing the hiragana test counts every hiragana lesson as done and opens katakana
    r = client.post("/kana/finish", json={"lesson": "HT", "correct": 18, "total": 20}, headers=h).json()
    assert r["passed"] and "H14" in r["newly"] and r["status"]["hira"]
    o = client.get("/kana", headers=h).json()
    assert "K1" in o["open"] and "K2" not in o["open"]
    assert client.post("/kana/finish", json={"lesson": "Z9", "correct": 1, "total": 1}, headers=h).status_code == 404
    # practice rounds count for the streak and weak kana, not for lessons
    assert client.post("/kana/finish", json={"lesson": "practice", "correct": 3, "total": 4, "missed": ["ア"]},
                       headers=h).json()["passed"] is False
    assert client.get("/me", headers=h).json()["streak"]["studied_today"]


def test_finishing_both_tests_ends_the_course_first_rule(client, locked_user):
    _, h = locked_user
    client.post("/kana/choice", json={"choice": "yes"}, headers=h)
    client.post("/kana/finish", json={"lesson": "HT", "correct": 20, "total": 20}, headers=h)
    assert client.get("/me", headers=h).json()["kana"]["first"] is True
    r = client.post("/kana/finish", json={"lesson": "KT", "correct": 16, "total": 20}, headers=h).json()
    assert r["status"]["finished"] and not r["status"]["first"]
    assert client.get("/kana", headers=h).json()["status"]["done"] == len(kana.LESSONS)


def test_bot_leaves_the_alphabet_question_to_the_app(client, locked_user):
    """/start shows the welcome card only; the app's goal pick (Kana or a JLPT level) asks it.
    Old "kana:no" buttons in chats still work."""
    uid, _ = locked_user
    n = len(TG_CALLS)
    client.post("/telegram/webhook", json=update(900, "/start", uid), headers=hook())
    assert not [p for ep, p in TG_CALLS[n:] if ep == "sendMessage" and "hiragana" in p.get("text", "")]
    cb = {"update_id": 901, "callback_query": {"id": "1", "chat_instance": "1", "data": "kana:no",
          "from": {"id": uid, "is_bot": False, "first_name": "M"},
          "message": {"message_id": 5, "date": 0, "chat": {"id": uid, "type": "private"}, "text": "x"}}}
    assert client.post("/telegram/webhook", json=cb, headers=hook()).json()["ok"]
    assert kana.status(uid)["choice"] == "no"
    assert userdb.get_user(uid)


def test_the_course_leaves_when_kana_is_read(client, locked_user):
    """Beginners keep the course and its letter reviews; whoever reads kana is not offered it any more"""
    import userdb
    import vocab
    uid, h = locked_user
    me = lambda: client.get("/me", headers=h).json()["kana"]
    client.post("/kana/choice", json={"choice": "yes"}, headers=h)
    client.post("/kana/finish", json={"lesson": "H1", "correct": 5, "total": 5, "right": list("あいうえお")}, headers=h)
    with userdb.conn() as c:
        c.execute("UPDATE cards SET due='2000-01-01' WHERE user_id=?", (uid,))
    k = me()
    assert k["first"] and not k["reads"] and k["due"] == 5
    # put off: still offered at N5, until the words known show that kana is read
    client.post("/kana/choice", json={"choice": "later"}, headers=h)
    assert not me()["reads"] and me()["due"] == 0
    n5 = [w["id"] for w in vocab.WORDS if w["level"] == "N5"]
    for w in n5[:100]:
        userdb.record_quiz(uid, w, True)
    assert me()["reads"] and client.get("/learn", headers=h).json()["kana"]["finished"]
    # on the course by choice: it stays, whatever they know, until N4 opens
    client.post("/kana/choice", json={"choice": "yes"}, headers=h)
    assert me()["first"] and not me()["reads"]
    userdb.pass_level_test(uid, "N4")
    k = me()
    assert k["reads"] and not k["first"] and k["cards"] == 5 and k["done"] == 1       # nothing is deleted


def test_i_can_read_kana(client, locked_user):
    uid, h = locked_user
    me = lambda: client.get("/me", headers=h).json()["kana"]
    client.post("/kana/choice", json={"choice": "no"}, headers=h)
    assert me()["reads"] and not me()["first"]
    client.post("/kana/finish", json={"lesson": "H1", "correct": 5, "total": 5, "right": ["あ"]}, headers=h)
    assert not me()["reads"]                               # started the course after all: it is listed again
