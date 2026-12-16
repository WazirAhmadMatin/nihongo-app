"""Quiz: every mode and level, timer, wrong-answer review, new words first."""
import re

import pytest

import main, userdb

LEVELS = ["N5", "N4", "N3", "N2", "N1"]


def right_answer(uid):
    s = userdb.load_quiz(uid)
    return next(c["text"] for c in s["current"]["choices"] if c["correct"])


@pytest.mark.parametrize("mode", main.QUIZ_MODES)
@pytest.mark.parametrize("level", LEVELS)
def test_every_mode_works_at_every_level(client, user, mode, level):
    uid, h = user
    r = client.post("/quiz/start", json={"level": level, "mode": mode, "total": 3, "time_limit": 5}, headers=h)
    assert r.status_code == 200, r.text
    card = r.json()
    assert card["time_limit"] == 5 and len(card["choices"]) == 4 and len(set(card["choices"])) == 4
    if mode == "cloze":
        assert "＿＿" in card["sentence"] and card["example_tr"]

    client.post("/quiz/answer", json={"answer": "definitely wrong", "ms": 1000}, headers=h)
    client.post("/quiz/answer", json={"timed_out": True, "ms": 5000}, headers=h)
    d = client.post("/quiz/answer", json={"answer": right_answer(uid), "ms": 800}, headers=h).json()
    s = d["summary"]
    assert d["finished"] and s["total"] == 3 and s["correct"] == 1 and s["timed_out"] == 1
    wrong = s["history"][0]
    assert not wrong["correct"] and wrong["answer"]
    assert userdb.load_quiz(uid) is None


def test_wrong_choice_is_explained(client, user):
    uid, h = user
    client.post("/quiz/start", json={"level": "N4", "mode": "meaning", "total": 1}, headers=h)
    wrong = next(c["text"] for c in userdb.load_quiz(uid)["current"]["choices"] if not c["correct"])
    s = client.post("/quiz/answer", json={"answer": wrong}, headers=h).json()["summary"]
    picked = next(c for c in s["history"][0]["choices"] if c["text"] == wrong)
    assert picked["why"]


def test_new_words_come_first(client, user):
    uid, h = user
    seen = []
    for _ in range(3):
        card = client.post("/quiz/start", json={"level": "N4", "topic": 1, "mode": "meaning", "total": 10},
                           headers=h).json()
        ids = []
        for i in range(10):
            ids.append(card["id"])
            d = client.post("/quiz/answer", json={"answer": right_answer(uid)}, headers=h).json()
            if d["finished"]:
                break
            card = d["next_card"]
        assert not set(ids) & set(seen), "a word came back while unseen words were left"
        seen += ids
    p = client.get("/quiz/progress?level=N4&topic=1&mode=meaning", headers=h).json()
    assert p["seen"] == 30


def test_stop_and_missed_only(client, user):
    uid, h = user
    assert client.post("/quiz/start", json={"mode": "meaning", "missed_only": True}, headers=h).status_code == 404
    assert client.get("/quiz/progress?mode=meaning", headers=h).json()["to_fix"] == 0
    client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 5}, headers=h)
    client.post("/quiz/answer", json={"answer": "wrong"}, headers=h)
    assert client.get("/quiz/progress?mode=meaning", headers=h).json()["to_fix"] == 1      # the "Fix mistakes" card
    assert client.get("/quiz/progress?level=N4&mode=meaning", headers=h).json()["to_fix"] == 0
    assert client.post("/quiz/stop", headers=h).json()["summary"]["total"] == 1
    assert client.post("/quiz/answer", json={"answer": "x"}, headers=h).status_code == 400
    assert client.post("/quiz/start", json={"mode": "meaning", "missed_only": True}, headers=h).status_code == 200


def test_bad_mode(client, user):
    _, h = user
    assert client.post("/quiz/start", json={"mode": "nope"}, headers=h).status_code == 400


@pytest.mark.parametrize("mode", main.QUIZ_MODES)
def test_same_word_never_shows_the_same_layout_twice(user, mode):
    """Going back to a word: the right answer moves and the wrong options change."""
    uid, _ = user
    wid = next(w["id"] for w in main.mode_pool(main.filter_words("N4"), mode))
    q = {"mode": mode, "order": [wid] * 30, "pool": [wid], "done": 0, "total": 30,
         "time_limit": 0, "seen": []}
    prev, fresh = None, []
    for i in range(30):
        q["done"] = i
        card = main.next_card(uid, q)
        pos = next(k for k, c in enumerate(q["current"]["choices"]) if c["correct"])
        wrong = {c["text"] for c in q["current"]["choices"] if not c["correct"]}
        assert len(card["choices"]) == 4 and len(set(card["choices"])) == 4
        if prev:
            assert pos != prev[0], "right answer stayed in the same place"
            fresh.append(len(wrong - prev[1]))
        prev = (pos, wrong)
    assert sum(fresh) / len(fresh) >= 2, f"wrong options barely changed: {fresh}"


def test_layout_memory_is_per_user(user):
    uid, _ = user
    w = main.BY_ID["N4-0100"]
    first = main.make_choice_details(w, "meaning")
    userdb.save_last_choices(uid, w["id"], "meaning", first)
    assert userdb.last_choices(uid, w["id"], "meaning")["pos"] == next(
        i for i, c in enumerate(first) if c["correct"])
    assert userdb.last_choices(uid + 1, w["id"], "meaning") is None


@pytest.mark.parametrize("mode", main.QUIZ_MODES)
def test_persian_users_get_everything_in_persian(client, user, mode):
    uid, h = user
    assert client.put("/me/settings", json={"lang": "fa"}, headers=h).json()["user"]["lang"] == "fa"
    card = client.post("/quiz/start", json={"level": "N4", "mode": mode, "total": 1}, headers=h).json()
    w = main.BY_ID[card["id"]]
    assert "english" not in card and "example_en" not in card
    if mode == "meaning":
        assert w["persian"] in card["choices"] and w["english"] not in card["choices"]
    if mode == "reverse":
        assert card["meaning"] == w["persian"]
    if mode == "cloze":
        assert card["example_tr"] == (w["example_fa"] or w["example_en"])
    wrong = next(c["text"] for c in userdb.load_quiz(uid)["current"]["choices"] if not c["correct"])
    s = client.post("/quiz/answer", json={"answer": wrong}, headers=h).json()["summary"]
    why = next(c["why"] for c in s["history"][0]["choices"] if c["text"] == wrong)
    assert re.search(r"[\u0600-\u06FF]", why), why          # explanation written in Persian


def test_language_setting_is_checked(client, user):
    _, h = user
    assert client.put("/me/settings", json={"lang": "de"}, headers=h).status_code == 400
    assert client.get("/me", headers=h).json()["user"]["lang"] == "en"


@pytest.mark.parametrize("mode", ["meaning", "reverse", "reading", "cloze"])
@pytest.mark.parametrize("lang", ["en", "fa"])
def test_answer_key_matches_the_server(client, user, mode, lang):
    """The app marks answers from the question's answer key; it must agree with the server every time."""
    uid, h = user
    client.post("/settings", json={"lang": lang}, headers=h)
    card = client.post("/quiz/start", json={"level": "N4", "mode": mode, "total": 4}, headers=h).json()
    for i in range(4):
        key = card["reveal"]
        assert key["answer"] in card["choices"] and len(key["why"]) == len(card["choices"])
        assert key["word"]["id"] == card["id"]
        pick = card["choices"][i % len(card["choices"])]
        d = client.post("/quiz/answer", json={"answer": pick, "ms": 500}, headers=h).json()
        assert d["correct"] == (pick == key["answer"]) and d["answer"] == key["answer"]
        if d["finished"]:
            break
        card = d["next_card"]


def test_missed_quiz_asks_the_most_missed_words_first():
    order = main.quiz_order(["a", "b", "c", "d"], {"a": (1, 0), "b": (2, 1), "c": (3, 0), "d": (4, 0)}, 3,
                            missed_only=True, wrong={"a": 1, "b": 5, "c": 3, "d": 1})
    assert order == ["b", "c", "a"]           # 5, 3, then the 1s by who was asked longest ago


def test_next_question_is_sent_ahead(client, user):
    """Each reply carries the question after the next one, so the app never waits between questions."""
    uid, h = user
    card = client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 4}, headers=h).json()
    ahead = card["upcoming"]
    assert ahead["card_number"] == 2 and "upcoming" not in ahead and ahead["reveal"]["answer"] in ahead["choices"]
    for n in range(2, 5):
        d = client.post("/quiz/answer", json={"answer": right_answer(uid)}, headers=h).json()
        assert d["next_card"] == ahead, "the question shown early must be the one the server checks"
        assert right_answer(uid) == ahead["reveal"]["answer"]
        ahead = d["upcoming"]
        assert (ahead is None) == (n == 4) and (ahead is None or ahead["card_number"] == n + 1)
    d = client.post("/quiz/answer", json={"answer": right_answer(uid)}, headers=h).json()
    assert d["finished"] and d["summary"]["correct"] == 4
