"""IT Japanese course: content checks and the API."""
import os, subprocess, sys

import it_japanese
import pytest


@pytest.fixture(autouse=True)
def owner(monkeypatch, user):
    monkeypatch.setenv("ADMIN_CHAT_ID", str(user[0]))


def test_it_data_is_clean():
    r = subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), "..", "..", "tools", "check_it.py")],
                       capture_output=True, text=True)
    assert r.returncode == 0, r.stdout


def test_every_unit_has_a_mission_and_words():
    for u in it_japanese.DATA["units"]:
        assert it_japanese.BY_UNIT["missions"].get(u["id"]), u["id"]
        assert len(it_japanese.BY_UNIT["vocab"].get(u["id"], [])) >= 10, u["id"]


def test_overview_and_unit(client, user):
    _, h = user
    o = client.get("/it", headers=h).json()
    assert len(o["units"]) == 23 and o["counts"]["vocab"] > 500 and o["missions_done"] == 0
    u = client.get("/it/units/u14", headers=h).json()
    assert u["unit"]["title_en"] == "Reporting a delay"
    assert u["missions"] and all("answer" not in q and "why" not in q for q in u["missions"][0]["quiz"])
    assert client.get("/it/units/nope", headers=h).status_code == 404


def test_finish_scores_on_the_server_and_pays_once(client, user):
    _, h = user
    m = it_japanese.TASKS["IT-M-09"]
    right = [q["answer"] for q in m["quiz"]]
    wrong = [(a + 1) % len(q["options"]) for a, q in zip(right, m["quiz"])]
    r = client.post("/it/finish/IT-M-09", json={"answers": wrong}, headers=h).json()
    assert r["pct"] == 0 and not r["passed"] and r["paw_earned"] == 0 and r["answers"] == right
    r = client.post("/it/finish/IT-M-09", json={"answers": right}, headers=h).json()
    assert r["passed"] and r["paw_earned"] == it_japanese.PAW
    again = client.post("/it/finish/IT-M-09", json={"answers": right}, headers=h).json()
    assert again["paw_earned"] == 0 and again["paw"] == r["paw"]
    # a worse try later keeps the best score
    client.post("/it/finish/IT-M-09", json={"answers": wrong}, headers=h)
    u = client.get("/it/units/u09", headers=h).json()
    assert u["missions"][0]["best"] == 100
    assert client.get("/it", headers=h).json()["missions_done"] == 1
    drill = client.post("/it/finish/IT-D-01", json={"answers": [0]}, headers=h).json()
    assert drill["total"] == 4
    assert client.post("/it/finish/IT-X-99", json={"answers": []}, headers=h).status_code == 404


def test_add_word_to_reviews_once(client, user):
    _, h = user
    vid = it_japanese.BY_UNIT["vocab"]["u12"][0]["id"]
    r = client.post("/it/words", json={"id": vid}, headers=h).json()
    assert r["added"]
    assert client.post("/it/words", json={"id": vid}, headers=h).json()["already"]
    # in the review deck under its own id, not as a copy among the learner's own words
    assert client.get("/words?level=MY", headers=h).json()["total"] == 0
    d = client.get("/deck", headers=h).json()
    card = next(x for x in d["items"] if x["kind"] == "it")
    assert card["id"] == vid and card["word"]["kanji"] == it_japanese.VOCAB[vid]["term"]
    assert client.get(f"/words/{vid}", headers=h).json()["me"]["in_cards"]
    u = client.get("/it/units/u12", headers=h).json()
    assert u["vocab"][0]["added"]
    assert client.post("/it/words", json={"id": "IT-V-9999"}, headers=h).status_code == 404


def test_only_the_owner_sees_it(client, user, monkeypatch):
    uid, h = user
    assert client.get("/me", headers=h).json()["features"]["it"] is True
    vid = it_japanese.BY_UNIT["vocab"]["u12"][0]["id"]
    client.post("/it/words", json={"id": vid}, headers=h)
    assert client.get("/me", headers=h).json()["today"]["due"] == 1
    monkeypatch.setenv("ADMIN_CHAT_ID", "1")
    # an IT card left over is out of the deck, its count, the word page and grading
    assert client.get("/me", headers=h).json()["today"]["due"] == 0
    assert all(x["kind"] != "it" for x in client.get("/deck", headers=h).json()["items"])
    assert client.get(f"/words/{vid}", headers=h).status_code == 404
    assert client.post("/review/grade", json={"word_id": vid, "grade": 2}, headers=h).status_code == 404
    assert client.post("/review/add", json={"word_id": vid}, headers=h).status_code == 404
    assert client.get("/me", headers=h).json()["features"]["it"] is False
    assert client.get("/it", headers=h).status_code == 404
    assert client.get("/it/units/u01", headers=h).status_code == 404
    assert client.post("/it/finish/IT-M-01", json={"answers": [0]}, headers=h).status_code == 404
    monkeypatch.setenv("IT_USERS", f"5, {uid}")
    assert client.get("/it", headers=h).status_code == 200


def test_furigana_reads_as_people_say_it():
    """Words the dictionary alone reads wrongly; the voices follow the furigana (tools/it_furigana.py, AROUND)"""
    lines = [[(t, r) for t, r, *_ in v["example_r"]] for v in it_japanese.DATA["vocab"]]
    lines += [[(t, r) for t, r, *_ in ln["jp_r"]] for k in ("expressions", "missions") for x in it_japanese.DATA[k] for ln in x["dialogue"]]
    read = {pair for line in lines for pair in line}
    assert {("日本", "にほん"), ("私", "わたし"), ("何", "なに"), ("三十分", "さんじゅっぷん"), ("人日", "にんにち")} <= read
    assert not {("日本", "にっぽん"), ("私", "わたくし"), ("人日", "じんじつ"), ("朝会", "ちょうかい")} & read


def test_every_line_has_its_clip():
    root = os.path.join(os.path.dirname(__file__), "..", "..")
    sys.path.insert(0, os.path.join(root, "tools"))
    from voice_cast import it_lines
    folder = os.path.join(root, "frontend", "public", "it_audio")
    assert set(it_lines()) == {f[:-4] for f in os.listdir(folder) if f.endswith(".m4a")}
