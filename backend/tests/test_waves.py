"""Waves 3 and 4: challenge, topics, goals, combos, seasonal, fun and secret
badges, ranks, and Maneki Legend's Final Trial."""
import time
from datetime import date, timedelta

import pytest

import kanji, rewards, userdb
from test_rewards import D, clock, studied, run_of, counter, ids, owned   # noqa: F401  (fixtures)


@pytest.fixture
def at(monkeypatch):
    now = {"t": "15:00"}
    monkeypatch.setattr(userdb, "now_hhmm", lambda user: now["t"])
    def set_(t):
        now["t"] = t
    return set_


def play(client, h, pattern, level="N5", mode="meaning", secs=0, ms=1000, missed=False):
    """A full quiz; pattern is a string of 1 (right) and 0 (wrong), one per question."""
    body = {"mode": mode, "total": len(pattern), "time_limit": secs}
    if missed:
        body["missed_only"] = True
    else:
        body["level"] = level
    card = client.post("/quiz/start", json=body, headers=h).json()
    assert "reveal" in card, card
    r = None
    for i, p in enumerate(pattern):
        ans = card["reveal"]["answer"] if p == "1" else "definitely wrong"
        r = client.post("/quiz/answer", json={"answer": ans, "ms": ms if isinstance(ms, int) else ms[i]}, headers=h).json()
        card = r.get("next_card")
    assert r["finished"]
    return r


def give(uid, *badges):
    with userdb.conn() as c:
        for b in badges:
            bid, _, lv = b.partition(":")
            c.execute("INSERT INTO badges(user_id, badge_id, level, earned_at) VALUES (?,?,?,?)", (uid, bid, int(lv or 1), time.time()))


def set_counter(uid, key, value):
    with userdb.conn() as c:
        rewards._set(c, uid, key, value)


def event(client, h, name, value="", tier=0):
    return client.post("/events", json={"name": name, "value": value, "tier": tier}, headers=h).json()


# ── Challenge ──────────────────────────────────────────────────────────────────
def test_graduates_are_level_medals(client, user, clock):
    uid, h = user                                              # the level ladder decides which level is open,
    r = play(client, h, "1" * 18 + "00", level="N4")          # so a graduate needs no other graduate
    assert "grad_n4" in ids(r["new_badges"])


def test_graduate_needs_20_questions_and_90_percent(client, user, clock):
    _, h = user
    assert "grad_n5" not in ids(play(client, h, "1" * 10, level="N5")["new_badges"])
    assert "grad_n5" not in ids(play(client, h, "1" * 17 + "000", level="N5")["new_badges"])


def test_four_seasons_needs_every_mode(client, user, clock):
    uid, h = user
    for m in ("meaning", "reverse", "reading"):
        assert "four_seasons" not in ids(play(client, h, "1" * 8 + "00", mode=m)["new_badges"])
    assert "four_seasons" in ids(play(client, h, "1" * 8 + "00", mode="cloze", level="N4")["new_badges"])


def test_kanji_hunter(client, user, clock):
    _, h = user
    assert "kanji_hunter" not in ids(play(client, h, "1" * 10, mode="reading", level="N5")["new_badges"])
    assert "kanji_hunter" in ids(play(client, h, "1" * 8 + "00", mode="reading", level="N3")["new_badges"])


# ── Topics ─────────────────────────────────────────────────────────────────────
def _mark_topic(uid, key, leave_one=True):
    _, wids = rewards.topics()[key]
    with userdb.conn() as c:
        for w in wids[:-1] if leave_one else wids:
            c.execute("INSERT INTO reviews(user_id, word_id, ts, day, kind, grade, correct) VALUES (?,?,?,?,?,?,1)",
                      (uid, w, time.time(), D.isoformat(), "quiz:meaning", None))
    return wids[-1]


def test_topic_master_and_foodie(client, user, clock):
    uid, h = user
    food = [k for k, (name, _) in rewards.topics().items() if name in rewards.FOOD][:3]
    news = []
    for k in food:
        last = _mark_topic(uid, k)
        news += client.post("/review/grade", json={"word_id": last, "grade": 3}, headers=h).json()["new_badges"]
    assert {"topic_master", "foodie_cat"} <= set(ids(news))
    assert counter(uid, "tmastered") == 3 and counter(uid, "tm_food") == 3


def test_topic_not_mastered_with_a_wrong_last_word(client, user, clock):
    uid, h = user
    k = next(iter(rewards.topics()))
    last = _mark_topic(uid, k)
    r = client.post("/review/grade", json={"word_id": last, "grade": 0}, headers=h).json()
    assert "topic_master" not in ids(r["new_badges"])


def test_topic_explorer(client, user, clock):
    uid, h = user
    keys = list(rewards.topics())[:10]
    for k in keys[:9]:
        client.post("/review/grade", json={"word_id": rewards.topics()[k][1][0], "grade": 2}, headers=h)
    assert "topic_explorer" not in owned(client, h)
    r = client.post("/review/grade", json={"word_id": rewards.topics()[keys[9]][1][0], "grade": 2}, headers=h).json()
    assert "topic_explorer" in ids(r["new_badges"])


def test_curious_cat_and_detective(client, user, clock):
    uid, h = user
    set_counter(uid, "examples", 99)
    assert "curious_cat" in ids(event(client, h, "example")["new_badges"])
    set_counter(uid, "searches", 49)
    client.get("/words?search=cat", headers=h)
    client.get("/words?search=cat&offset=50", headers=h)        # more results of the same search: not counted
    assert counter(uid, "searches") == 50
    assert "detective" in owned(client, h)


# ── Goals ──────────────────────────────────────────────────────────────────────
def test_goal_setter_and_countdown(client, user, clock):
    uid, h = user
    exam = D
    client.put("/me/settings", json={"exam_date": exam.isoformat()}, headers=h)
    studied(uid, *[exam - timedelta(days=k) for k in range(1, 31)])
    o = owned(client, h)
    assert "goal_setter" in o and "countdown_cat" in o


def test_countdown_needs_every_day(client, user, clock):
    uid, h = user
    client.put("/me/settings", json={"exam_date": D.isoformat()}, headers=h)
    studied(uid, *[D - timedelta(days=k) for k in range(1, 31) if k != 12])
    assert "countdown_cat" not in owned(client, h)


def test_word_collector_levels_and_exam_ready(client, user, clock):
    uid, h = user
    client.put("/me/settings", json={"level": "N5"}, headers=h)
    n5 = [w["id"] for w in rewards._vocab.filter_words("N5")]
    with userdb.conn() as c:
        for w in n5:
            c.execute("INSERT INTO reviews(user_id, word_id, ts, day, kind, grade, correct) VALUES (?,?,?,?,?,?,0)",
                      (uid, w, time.time(), D.isoformat(), "quiz:meaning", None))
    d = client.get("/badges", headers=h).json()
    lv = d["owned"]["word_collector"]["level"]
    assert lv == (2 if len(n5) < 1000 else 3)
    assert "exam_ready" in d["owned"]


# ── Combos and ranks ───────────────────────────────────────────────────────────
def test_combo_needs_all_three(client, user, clock):
    uid, h = user
    give(uid, "cheetah", "perfect_pounce")
    assert "ninja_cat" not in owned(client, h)
    give(uid, "monthly_master")
    d = client.get("/badges", headers=h).json()
    assert "ninja_cat" in d["owned"] and d["catalog"]["ninja_cat"]["points"] == 600


def test_scholar_needs_word_collector_level_3(client, user, clock):
    uid, h = user
    give(uid, "four_seasons", "kanji_hunter", "word_collector:2")
    assert "scholar_cat" not in owned(client, h)
    with userdb.conn() as c:
        c.execute("UPDATE badges SET level=3 WHERE user_id=? AND badge_id='word_collector'", (uid,))
    assert "scholar_cat" in owned(client, h)


def test_festival_cat(client, user, clock):
    uid, h = user
    set_counter(uid, f"seasonal:{D.year}", 3)
    assert "festival_cat" not in owned(client, h)
    set_counter(uid, f"seasonal:{D.year}", 4)
    assert "festival_cat" in owned(client, h)


def test_festival_cat_counts_seasons_of_medals_from_other_years(client, user, clock):
    """Each season medal is earned once: with three of them from last year, this year's days still count."""
    uid, h = user
    give(uid, "new_year_cat", "summer_festival", "jlpt_day")
    y = D.year - 1
    studied(uid, date(y, 1, 1), date(y, 8, 14), rewards.jlpt_days(y).pop())
    assert client.get("/badges", headers=h).json()["progress"]["festival_cat"] == {"value": 3, "goal": 4}
    moon = next(iter(d for d in rewards.TSUKIMI if d.year == y))
    studied(uid, moon)
    assert "festival_cat" in owned(client, h)


def test_seasons_of_a_year():
    weekends = {date(2027, 3, 6) + timedelta(days=7 * i + k) for i in range(4) for k in (0, 1)}
    assert rewards.seasons_of(weekends) == {2027: {"weekend_warrior"}}
    assert rewards.seasons_of(weekends - {date(2027, 3, 21)}) == {}
    assert rewards.seasons_of({date(2027, 4, 8 + i) for i in range(7)}) == {2027: {"sakura_season"}}
    assert rewards.seasons_of(set(), {2026}) == {2026: {"jlpt_day"}}


def test_a_lesson_counts_as_studying_for_the_medals(client, user, clock, at):
    """New Year Cat and Night Owl say "study": a kanji lesson is studying too."""
    uid, h = user
    clock(date(2027, 1, 1)); at("23:20")
    r = client.post("/kanji/lesson/done", json={"kanji": kanji.ORDER[:2]}, headers=h).json()
    assert {"new_year_cat", "night_owl", "first_step"} <= set(ids(r["new_badges"]))


def test_exam_ready_shows_how_many_words(client, user, clock):
    uid, h = user
    play(client, h, "1" * 10)
    client.put("/me/settings", json={"level": "N5"}, headers=h)
    p = client.get("/badges", headers=h).json()["progress"]["exam_ready"]
    assert p == {"value": 10, "goal": rewards.LEVEL_SIZE["N5"]}


def test_ranks(client, user, clock):
    uid, h = user
    assert client.get("/badges", headers=h).json()["rank"]["id"] == "kitten"
    give(uid, *list(rewards.BADGES)[:12])
    r = client.get("/badges", headers=h).json()["rank"]
    assert r["id"] == "house_cat" and r["next"]["id"] == "ninja"


def test_secret_badges_hidden_until_found_and_jokes_give_no_points(client, user, clock):
    _, h = user
    b = client.get("/badges", headers=h).json()
    assert not any(c["secret"] for c in b["catalog"].values())        # none found: none listed, no count
    assert "lucky_cat" not in b["progress"] and "warm_paws" in b["catalog"]
    assert "trickster_cat" not in b["catalog"] and "ninja_cat" in b["catalog"]      # secret combos wait too
    for _ in range(10):
        client.post("/events", json={"name": "cat_tap", "value": "1"}, headers=h)
    cat = client.get("/badges", headers=h).json()["catalog"]
    assert [k for k, c in cat.items() if c["secret"]] == ["pet_the_cat"]       # only what was found
    assert "trickster_cat" not in cat and "annoyed_cat" not in cat
    assert rewards.POINTS["zero_hero"] == 0 and rewards.POINTS["sleepy_brain"] == 0


# ── Seasonal ───────────────────────────────────────────────────────────────────
@pytest.mark.parametrize("day,badge", [
    (date(2027, 1, 1), "new_year_cat"), (date(2027, 2, 22), "cat_day"), (date(2027, 4, 30), "birthday_cat"),
    (date(2027, 8, 14), "summer_festival"), (date(2027, 9, 15), "tsukimi_cat"), (date(2027, 8, 13), "friday_13"),
    (date(2027, 12, 5), "jlpt_day"),
])
def test_special_days(client, user, clock, day, badge):
    _, h = user
    clock(day)
    r = play(client, h, "1" * 5)
    assert badge in ids(r["new_badges"])


def test_no_special_day_badge_on_ordinary_days(client, user, clock):
    _, h = user
    clock(date(2027, 3, 3))
    r = play(client, h, "1" * 5)
    assert not set(ids(r["new_badges"])) & {"new_year_cat", "cat_day", "birthday_cat", "summer_festival", "tsukimi_cat", "friday_13", "jlpt_day"}


def test_jlpt_day_by_opening_the_app(client, user, clock):
    _, h = user
    clock(date(2027, 7, 4))                                    # first Sunday of July 2027
    assert "jlpt_day" in ids(client.get("/me", headers=h).json()["new_badges"])


def test_sakura_season_and_weekend_warrior(client, user, clock):
    uid, h = user
    studied(uid, *[date(2026, 4, 3) + timedelta(days=i) for i in range(7)])
    sat = date(2026, 5, 2)                                      # a Saturday
    studied(uid, *[sat + timedelta(days=7 * w + k) for w in range(4) for k in (0, 1)])
    o = owned(client, h)
    assert "sakura_season" in o and "weekend_warrior" in o


def test_weekend_warrior_needs_four_weekends_in_a_row(client, user, clock):
    uid, h = user
    sat = date(2026, 5, 2)
    studied(uid, *[sat + timedelta(days=7 * w + k) for w in (0, 1, 3, 4) for k in (0, 1)])
    assert "weekend_warrior" not in owned(client, h)


# ── Fun: time of day ───────────────────────────────────────────────────────────
@pytest.mark.parametrize("hhmm,badge", [("23:30", "night_owl"), ("05:30", "early_bird")])
def test_time_of_day(client, user, clock, at, hhmm, badge):
    _, h = user
    at(hhmm)
    assert badge in ids(play(client, h, "1" * 5)["new_badges"])


def test_night_marathon_and_lunch_break_need_five_days(client, user, clock, at):
    _, h = user
    for i in range(5):
        clock(D + timedelta(days=i))
        at("02:10")
        r = play(client, h, "1" * 5)
        at("12:20")
        r2 = play(client, h, "1" * 5)
    got = set(ids(r["new_badges"])) | set(ids(r2["new_badges"]))
    assert {"night_marathon", "lunch_break"} <= got


def test_habit_cat(client, user, clock, at):
    _, h = user
    at("19:05")
    for i in range(7):
        clock(D + timedelta(days=i))
        r = play(client, h, "1" * 5)
    assert "habit_cat" in ids(r["new_badges"])


# ── Secret: inside a quiz ──────────────────────────────────────────────────────
def test_butterfingers(client, user, clock, monkeypatch):
    _, h = user
    # guesses on words never met don't count: a beginner isn't "butterfingers"
    assert "butterfingers" not in ids(play(client, h, "1100011111", level="N5")["new_badges"])
    monkeypatch.setattr(userdb, "has_met", lambda *a: True)
    assert "butterfingers" in ids(play(client, h, "1100011111", level="N5")["new_badges"])


def test_lucky_cat_lightning_paws_overthinker(client, user, clock):
    _, h = user
    r = play(client, h, "1" * 5, secs=10, ms=9700)
    assert "lucky_cat" in ids(r["new_badges"])
    assert "lightning_paws" in ids(play(client, h, "1" * 5, ms=300)["new_badges"])
    assert "overthinker" in ids(play(client, h, "1" * 5, secs=20, ms=19400)["new_badges"])


def test_comeback_kid(client, user, clock):
    _, h = user
    assert "comeback_kid" not in ids(play(client, h, "1110011111")["new_badges"])
    assert "comeback_kid" in ids(play(client, h, "0100011111")["new_badges"])


def test_photo_finish(client, user, clock):
    _, h = user
    assert "photo_finish" not in ids(play(client, h, "1" * 5, secs=5, ms=[4500, 4500, 3000, 4500, 4500])["new_badges"])
    assert "photo_finish" in ids(play(client, h, "1" * 5, secs=5, ms=4200)["new_badges"])


def test_zero_hero_then_phoenix_quiz(client, user, clock):
    _, h = user
    assert "zero_hero" in ids(play(client, h, "0" * 5)["new_badges"])
    assert "phoenix_quiz" in ids(play(client, h, "1" * 5)["new_badges"])


def test_lucky_seven_and_same_again(client, user, clock):
    _, h = user
    for i in range(7):
        r = play(client, h, "1110110011")
        if i == 4:
            assert "same_again" in ids(r["new_badges"])
    assert "lucky_seven" in ids(r["new_badges"])


def test_hat_trick(client, user, clock):
    _, h = user
    for _ in range(2):
        assert "hat_trick" not in ids(play(client, h, "1" * 10)["new_badges"])
    assert "hat_trick" in ids(play(client, h, "1" * 10)["new_badges"])


def test_marathon_cat(client, user, clock):
    uid, h = user
    with userdb.conn() as c:
        c.execute("INSERT INTO activity(user_id, day, reviews, correct, new_words) VALUES (?,?,495,400,0)", (uid, D.isoformat()))
    assert "marathon_cat" in ids(play(client, h, "1" * 5)["new_badges"])


def test_quitter_not(client, user, clock):
    _, h = user
    for _ in range(3):
        card = client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 10}, headers=h).json()
        client.post("/quiz/answer", json={"answer": card["reveal"]["answer"], "ms": 900}, headers=h)
        client.post("/quiz/stop", headers=h)
    assert "quitter_not" in ids(play(client, h, "1" * 20)["new_badges"])


def test_sleepy_brain_and_midnight_cat(client, user, clock, at):
    _, h = user
    at("02:30")
    assert "sleepy_brain" in ids(play(client, h, "00011")["new_badges"])
    at("00:00")
    assert "midnight_cat" in ids(play(client, h, "11111")["new_badges"])


def test_same_mistake_and_nemesis(client, user, clock):
    uid, h = user
    wid = rewards._vocab.filter_words("N5")[0]["id"]
    with userdb.conn() as c:
        for _ in range(10):
            c.execute("INSERT INTO reviews(user_id, word_id, ts, day, kind, grade, correct) VALUES (?,?,?,?,?,?,0)",
                      (uid, wid, time.time(), D.isoformat(), "quiz:meaning", None))
    r = play(client, h, "1", missed=True)                     # the only missed word, now right
    assert "nemesis" in ids(r["new_badges"])
    with userdb.conn() as c:
        c.execute("DELETE FROM reviews WHERE user_id=?", (uid,))
        for _ in range(4):
            c.execute("INSERT INTO reviews(user_id, word_id, ts, day, kind, grade, correct) VALUES (?,?,?,?,?,?,0)",
                      (uid, wid, time.time(), D.isoformat(), "quiz:meaning", None))
    assert "same_mistake" in ids(play(client, h, "0", missed=True)["new_badges"])


# ── Secret: things only the app sees ───────────────────────────────────────────
def test_app_events(client, user, clock):
    uid, h = user
    for i in range(50):
        r = event(client, h, "gif", f"https://media.giphy.com/{i}.gif")
    assert "cat_lover" in ids(r["new_badges"])
    event(client, h, "gif", "https://media.giphy.com/1.gif")        # the same GIF again: not counted
    assert counter(uid, "gifs") == 50
    for i in range(24):
        r = event(client, h, "track", f"Track {i}", tier=4 if i < 6 else 2)
    assert "dj_cat" in ids(r["new_badges"]) and "panic_lover" in owned(client, h)   # Panic Lover came at the 6th panic track
    for _ in range(5):
        r = event(client, h, "cat_tap", "10")
    assert {"pet_the_cat", "annoyed_cat"} <= set(ids(r["new_badges"])) | set(owned(client, h))
    for s in ("home", "learn", "quiz", "words", "settings"):
        event(client, h, "screen", s)
    assert "explorer" in ids(event(client, h, "screen", "me")["new_badges"])
    assert event(client, h, "nonsense")["new_badges"] == []


def test_cat_taps_are_capped(client, user, clock):
    uid, h = user
    event(client, h, "cat_tap", "9999")
    assert counter(uid, "cat_taps") == 10


def test_night_mode_counts_days(client, user, clock):
    uid, h = user
    for i in range(7):
        clock(D + timedelta(days=i))
        event(client, h, "dark")
        event(client, h, "dark")                                  # twice a day counts once
    assert counter(uid, "dark_days") == 7 and "night_mode" in owned(client, h)


def test_regular_and_anniversary(client, user, clock):
    uid, h = user
    client.get("/me", headers=h)
    client.get("/me", headers=h)                      # asked again a moment later: the same visit
    client.get("/me?quiet=1", headers=h)
    assert counter(uid, "opens") == 1
    set_counter(uid, "opens", 99)
    set_counter(uid, "opened_at", time.time() - 3600)
    with userdb.conn() as c:
        c.execute("UPDATE users SET created_at=? WHERE user_id=?", (time.time() - 400 * 86400, uid))
    got = ids(client.get("/me", headers=h).json()["new_badges"])
    assert "regular" in got and "first_anniversary" in got


# ── Iron Paws level 2 and the Maneki Legend ────────────────────────────────────
def test_iron_paws_level_two(client, user, clock):
    uid, h = user
    studied(uid, *run_of(D, 200))
    assert owned(client, h)["iron_paws"]["level"] == 2


def test_final_trial(client, user, clock):
    uid, h = user
    r = client.post("/quiz/start", json={"mode": "meaning", "trial": True}, headers=h)
    assert r.status_code == 400                                 # not ready yet
    give(uid, "lightning_cheetah", "unbroken_thread", "year_cat", "grad_n1", "iron_paws:2", *rewards.COMBOS)
    assert client.get("/badges", headers=h).json()["trial"]["ready"]
    card = client.post("/quiz/start", json={"mode": "meaning", "trial": True, "level": "N5", "total": 3}, headers=h).json()
    assert card["quiz_total"] == 100 and card["time_limit"] == 5   # the trial's own rules
    assert client.post("/quiz/start", json={"mode": "meaning", "trial": True}, headers=h).status_code == 400   # once a month
    r = None
    for i in range(100):
        ans = card["reveal"]["answer"] if i >= 4 else "wrong"       # 96%
        r = client.post("/quiz/answer", json={"answer": ans, "ms": 1500}, headers=h).json()
        card = r.get("next_card")
    assert "maneki_legend" in ids(r["new_badges"])
    assert client.get("/badges", headers=h).json()["rank"]["id"] == "legend"


def test_final_trial_needs_95_percent(client, user, clock):
    uid, h = user
    give(uid, "lightning_cheetah", "unbroken_thread", "year_cat", "grad_n1", "iron_paws:2", *rewards.COMBOS)
    card = client.post("/quiz/start", json={"mode": "meaning", "trial": True}, headers=h).json()
    for i in range(100):
        r = client.post("/quiz/answer", json={"answer": card["reveal"]["answer"] if i >= 6 else "x", "ms": 1500}, headers=h).json()
        card = r.get("next_card")
    assert "maneki_legend" not in ids(r["new_badges"])
    clock(D + timedelta(days=31))
    assert client.get("/badges", headers=h).json()["trial"]["tried_this_month"] is False


# ── Speed stays reasonable ─────────────────────────────────────────────────────
def test_quiz_answers_award_nothing_until_the_end(client, user, clock, at):
    _, h = user
    at("23:30")
    card = client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 5, "time_limit": 10}, headers=h).json()
    for i in range(4):
        r = client.post("/quiz/answer", json={"answer": card["reveal"]["answer"], "ms": 300}, headers=h).json()
        assert "new_badges" not in r                               # no pop-ups mid-quiz
        card = r["next_card"]
    r = client.post("/quiz/answer", json={"answer": card["reveal"]["answer"], "ms": 300}, headers=h).json()
    assert {"night_owl", "lightning_paws"} <= set(ids(r["new_badges"]))
