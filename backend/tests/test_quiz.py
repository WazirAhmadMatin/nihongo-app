"""Quiz: every mode and level, timer, wrong-answer review, new words first."""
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
        assert "＿＿" in card["sentence"] and card["example_en"]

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
    client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 5}, headers=h)
    client.post("/quiz/answer", json={"answer": "wrong"}, headers=h)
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


def test_persian_quiz_asks_for_the_persian_meaning(client, user):
    uid, h = user
    card = client.post("/quiz/start", json={"level": "N5", "mode": "persian", "total": 1}, headers=h).json()
    assert card["kanji"] and "english" not in card
    w = main.BY_ID[card["id"]]
    assert w["persian"] in card["choices"]
    d = client.post("/quiz/answer", json={"answer": w["persian"]}, headers=h).json()
    assert d["correct"] and d["word"]["persian"] == w["persian"]
