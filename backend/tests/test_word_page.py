"""The word page and the app's one "known" rule (known = latest answer right; learning = met, not known)."""
import userdb


def _word(text):
    import vocab
    return next(w for w in vocab.WORDS if w["kanji"] == text)


def test_word_page_links_its_kanji_and_record(client, user):
    uid, h = user
    w = _word("明日")
    d = client.get(f"/words/{w['id']}", headers=h).json()
    assert d["kanji"] == "明日" and d["me"]["state"] == "new" and not d["me"]["in_cards"] and d["me"]["can_add"]
    assert [k["kanji"] for k in d["kanji_in"]] == ["明", "日"] and all(k["state"] == "new" for k in d["kanji_in"])
    assert d["kanji_in"][1]["kw"]

    # learn 日 in a kanji lesson: the word page shows it learned
    client.post("/kanji/lesson/done", json={"kanji": ["日"]}, headers=h)
    client.post("/review/add", json={"word_id": w["id"]}, headers=h)
    d = client.get(f"/words/{w['id']}", headers=h).json()
    assert d["kanji_in"][1]["state"] == "learning" and d["kanji_in"][0]["state"] == "new"
    assert d["me"]["in_cards"] and d["me"]["state"] == "learning" and d["me"]["answers"] == 0

    client.post("/review/grade", json={"word_id": w["id"], "grade": 0}, headers=h)
    client.post("/review/grade", json={"word_id": w["id"], "grade": 2}, headers=h)
    me = client.get(f"/words/{w['id']}", headers=h).json()["me"]
    assert me["state"] == "known" and me["answers"] == 2 and me["right"] == 1 and me["last_miss"]


def test_kana_only_word_has_no_kanji_and_unknown_is_404(client, user):
    _, h = user
    assert client.get(f"/words/{_word('ねこ')['id']}", headers=h).json()["kanji_in"] == []
    assert client.get("/words/N5-nope", headers=h).status_code == 404


def test_locked_level_word_cannot_be_added(client, locked_user):
    _, h = locked_user
    import vocab
    w = next(x for x in vocab.WORDS if x["level"] == "N1")
    assert client.get(f"/words/{w['id']}", headers=h).json()["me"]["can_add"] is False


def test_one_known_rule_in_progress_home_and_kanji(client, user):
    uid, h = user
    w = _word("明日")
    client.post("/review/add", json={"word_id": w["id"]}, headers=h)
    client.post("/review/grade", json={"word_id": w["id"], "grade": 2}, headers=h)    # right: known
    n5 = next(l for l in client.get("/stats", headers=h).json()["levels"] if l["level"] == "N5")
    assert n5["known"] == 1 and n5["learning"] == 0
    assert client.get("/me", headers=h).json()["home"]["known"] == 1
    k = client.get("/kanji/k/明", headers=h).json()
    row = next(x for x in k["words"] if x["id"] == w["id"])
    assert row["known"] and row["state"] == "known" and row["in_cards"] and k["known_words"] == 1

    client.post("/review/grade", json={"word_id": w["id"], "grade": 0}, headers=h)    # missed: learning again
    n5 = next(l for l in client.get("/stats", headers=h).json()["levels"] if l["level"] == "N5")
    assert n5["known"] == 0 and n5["learning"] == 1
    k = client.get("/kanji/k/明", headers=h).json()
    row = next(x for x in k["words"] if x["id"] == w["id"])
    assert row["state"] == "learning" and row["in_cards"] and k["known_words"] == 0
    with userdb.conn() as c:
        assert userdb.word_states(c, uid, [w["id"], "N5-nope"]) == {w["id"]: "learning"}
        assert userdb.word_states(c, uid, []) == {}


def test_progress_road_and_my_word_list(client, user):
    uid, h = user
    a, b = _word("明日"), _word("ねこ")
    for w, g in ((a, 2), (b, 0)):
        client.post("/review/add", json={"word_id": w["id"]}, headers=h)
        client.post("/review/grade", json={"word_id": w["id"], "grade": g}, headers=h)
    road = client.get("/stats", headers=h).json()["road"]
    assert road["level"] == "N5" and road["words"]["known"] == 1 and road["words"]["total"] > 500
    assert road["kanji"]["learned"] == 0 and road["kanji"]["total"] > 50 and road["kana"]["total"] > 10
    mine = client.get("/words?mine=1", headers=h).json()["words"]
    assert [w["id"] for w in mine] == [b["id"], a["id"]]          # the newest first
    assert [w["state"] for w in mine] == ["learning", "known"]
    found = client.get("/words?search=tomorrow", headers=h).json()["words"]
    assert any(w["id"] == a["id"] and w["state"] == "known" for w in found)
    client.post("/kanji/lesson/done", json={"kanji": ["日"]}, headers=h)
    assert client.get("/stats", headers=h).json()["road"]["kanji"]["learned"] == 1
