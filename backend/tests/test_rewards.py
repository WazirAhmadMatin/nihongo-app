"""Badges, paw points, Nap Days and streak rescues."""
from datetime import date, timedelta

import pytest

import rewards, userdb

D = date(2027, 3, 15)          # "today" in these tests


@pytest.fixture
def clock(monkeypatch):
    """Move the app's clock: clock(day) makes `day` today for everyone."""
    now = {"d": D}
    monkeypatch.setattr(userdb, "today", lambda user: now["d"])
    monkeypatch.setattr(userdb, "now_hhmm", lambda user: "15:00")     # no time-of-day badges by accident
    def set_(d):
        now["d"] = d
    return set_


def studied(uid, *days):
    with userdb.conn() as c:
        for d in days:
            c.execute("""INSERT INTO activity(user_id, day, reviews, correct, new_words) VALUES (?,?,5,5,0)
                         ON CONFLICT(user_id, day) DO NOTHING""", (uid, d.isoformat()))


def run_of(end, n):
    return [end - timedelta(days=i) for i in range(n)]


def give_points(uid, n):
    with userdb.conn() as c:
        rewards._paw(c, uid, "test-gift", n)


def counter(uid, key):
    with userdb.conn() as c:
        return rewards._counters(c, uid).get(key, 0)


@pytest.fixture(autouse=True)
def no_random_topic_explorer(monkeypatch):
    """A quiz's 10 random words can come from 10 topics and earn Topic Explorer by chance.
    These tests count exact badges, so that rule is off here (test_waves tests it on its own)."""
    monkeypatch.setattr(rewards, "SIMPLE", [r for r in rewards.SIMPLE if r[1] != "topic_explorer"])


def play_quiz(client, h, *, right=10, total=10, secs=5, mode="meaning", ms=1000):
    """A full quiz answering the first `right` questions correctly. Returns the last response."""
    card = client.post("/quiz/start", json={"level": "N5", "mode": mode, "total": total, "time_limit": secs},
                       headers=h).json()
    for i in range(total):
        ans = card["reveal"]["answer"] if i < right else "definitely wrong"
        r = client.post("/quiz/answer", json={"answer": ans, "ms": ms}, headers=h).json()
        card = r.get("next_card")
    assert r["finished"]
    return r


def ids(new):
    return [b["id"] for b in new]


def owned(client, h):
    return client.get("/badges", headers=h).json()["owned"]


# ── Streak badges ──────────────────────────────────────────────────────────────
def test_streak_badges_count_past_days(client, user, clock):
    uid, h = user
    studied(uid, *run_of(D, 7))
    d = client.get("/badges", headers=h).json()
    assert {"warm_paws", "one_week"} <= set(d["owned"]) and "monthly_master" not in d["owned"]
    assert d["progress"]["monthly_master"] == {"value": 7, "goal": 30}
    assert d["paw"] == 40 + 100 + 4                   # two badges and today's study points


def test_year_cat_needs_iron_paws(client, user, clock):
    uid, h = user
    days = run_of(D, 365)
    studied(uid, *[d for d in days if d != D - timedelta(days=50)])
    with userdb.conn() as c:                          # day 50 kept by a rescue, so never 100 real days in a row… almost
        c.execute("INSERT INTO streak_saves(user_id, day, kind) VALUES (?,?,'rescue')", (uid, (D - timedelta(days=50)).isoformat()))
    o = owned(client, h)
    assert "hundred_days" in o and "iron_paws" in o   # 314 real days in a row before the saved day
    assert "year_cat" in o


def test_year_cat_waits_without_iron_paws(client, user, clock):
    uid, h = user
    studied(uid, *[d for d in run_of(D, 365) if (D - d).days % 60 != 30])
    with userdb.conn() as c:
        for d in run_of(D, 365):
            if (D - d).days % 60 == 30:
                c.execute("INSERT INTO streak_saves(user_id, day, kind) VALUES (?,?,'nap')", (uid, d.isoformat()))
    o = owned(client, h)
    assert "hundred_days" in o and "iron_paws" not in o and "year_cat" not in o


# ── Quiz badges ────────────────────────────────────────────────────────────────
def test_perfect_flash_quiz(client, user, clock):
    uid, h = user
    r = play_quiz(client, h, right=10, secs=5, ms=1000)
    assert set(ids(r["new_badges"])) == {"sharp_whiskers", "perfect_pounce", "quick_kitten", "cheetah_cub", "cheetah",
                                         "calm_under_fire", "first_step"}
    assert r["rewards"]["paw"] == 4 * (10 + 25 + 10 + 25 + 50 + 50 + 10) + 120 + 4   # badges, the quiz, today's study
    assert r["rewards"]["quiz_paw"] == {"points": 120, "base": 96, "length": 0, "speed": 24}


def test_eighty_percent_untimed(client, user, clock):
    _, h = user
    r = play_quiz(client, h, right=8, secs=0)
    assert set(ids(r["new_badges"])) == {"sharp_whiskers", "first_step"}
    r = play_quiz(client, h, right=7, secs=0)
    assert "sharp_whiskers" not in ids(r["new_badges"])      # already owned; 70% wouldn't earn it anyway


def test_short_quiz_does_not_count(client, user, clock):
    _, h = user
    r = play_quiz(client, h, total=5, right=5, secs=5)
    assert ids(r["new_badges"]) == ["first_step"] and r["rewards"]["paw"] == 4 + 40 + 60     # 5 questions at 5 s still pay paw points


def test_slow_flash_quiz_is_not_a_cheetah(client, user, clock):
    _, h = user
    r = play_quiz(client, h, right=10, secs=5, ms=4000)
    assert "cheetah" not in ids(r["new_badges"]) and "cheetah_cub" not in ids(r["new_badges"])
    assert "quick_kitten" in ids(r["new_badges"])


def test_lightning_cheetah_waits_for_monthly_master(client, user, clock):
    uid, h = user
    with userdb.conn() as c:
        rewards._set(c, uid, "flash_gold", 10)
    assert "lightning_cheetah" not in owned(client, h)
    studied(uid, *run_of(D, 30))
    o = owned(client, h)
    assert {"monthly_master", "lightning_cheetah"} <= set(o)


def test_right_answers_in_a_row_carry_across_quizzes(client, user, clock):
    uid, h = user
    play_quiz(client, h, right=10, secs=0)
    play_quiz(client, h, right=10, secs=0)
    assert counter(uid, "run") == 20 and counter(uid, "best_run") == 20
    play_quiz(client, h, right=3, secs=0)
    assert counter(uid, "run") == 0 and counter(uid, "best_run") == 23


def test_unbroken_thread_needs_a_week(client, user, clock):
    uid, h = user
    with userdb.conn() as c:
        rewards._set(c, uid, "best_run", 50)
    assert "unbroken_thread" not in owned(client, h)
    studied(uid, *run_of(D, 7))
    assert "unbroken_thread" in owned(client, h)


def test_comeback_cat(client, user, clock):
    uid, h = user
    play_quiz(client, h, right=0, total=10, secs=0)         # 10 words missed
    with userdb.conn() as c:
        c.execute("DELETE FROM reviews WHERE user_id=? AND correct=1", (uid,))
    card = client.post("/quiz/start", json={"mode": "meaning", "missed_only": True, "total": 10}, headers=h).json()
    for _ in range(10):
        r = client.post("/quiz/answer", json={"answer": card["reveal"]["answer"], "ms": 900}, headers=h).json()
        card = r.get("next_card")
    assert counter(uid, "comeback") == 10
    card = client.post("/quiz/start", json={"mode": "meaning", "missed_only": True, "total": 10}, headers=h).json()
    for _ in range(10):
        r = client.post("/quiz/answer", json={"answer": card["reveal"]["answer"], "ms": 900}, headers=h).json()
        card = r.get("next_card")
    assert counter(uid, "comeback") == 10                    # they had come back already


# ── Review badges ──────────────────────────────────────────────────────────────
def test_inbox_zero(client, user, clock):
    uid, h = user
    items = client.get("/review/queue", headers=h).json()["items"]
    assert len(items) == 10
    news = []
    for it in items:
        news += client.post("/review/grade", json={"word_id": it["word"]["id"], "grade": 3}, headers=h).json()["new_badges"]
    assert "inbox_zero" in ids(news)


def test_inbox_zero_not_while_cards_are_left(client, user, clock):
    _, h = user
    items = client.get("/review/queue", headers=h).json()["items"]
    for it in items[:-1]:
        r = client.post("/review/grade", json={"word_id": it["word"]["id"], "grade": 3}, headers=h).json()
        assert "inbox_zero" not in ids(r["new_badges"])
    r = client.post("/review/grade", json={"word_id": items[0]["word"]["id"], "grade": 0}, headers=h).json()
    assert "inbox_zero" not in ids(r["new_badges"])        # "Again" makes it due today once more


def test_old_friend(client, user, clock):
    uid, h = user
    wid = client.get("/review/queue", headers=h).json()["items"][0]["word"]["id"]
    with userdb.conn() as c:
        c.execute("INSERT INTO cards(user_id, word_id, reps, ivl, ease, due, lapses, added) VALUES (?,?,3,30,2.5,?,0,?)",
                  (uid, wid, D.isoformat(), (D - timedelta(days=200)).isoformat()))
    r = client.post("/review/grade", json={"word_id": wid, "grade": 2}, headers=h).json()
    assert "old_friend" in ids(r["new_badges"])


def test_long_memory(client, user, clock):
    uid, h = user
    words = [w["id"] for w in client.get("/words?level=N5&limit=101", headers=h).json()["words"]]
    with userdb.conn() as c:
        for w in words[:100]:
            c.execute("INSERT INTO cards(user_id, word_id, reps, ivl, ease, due, lapses, added) VALUES (?,?,5,30,2.5,?,0,?)",
                      (uid, w, (D + timedelta(days=30)).isoformat(), D.isoformat()))
    d = client.get("/badges", headers=h).json()
    assert "long_memory" in d["owned"] and d["progress"]["elephant_cat"] == {"value": 100, "goal": 1000}


# ── Paw points and badges are given once, even with parallel requests ─────────
def test_badge_and_points_given_once(client, user, clock):
    uid, h = user
    with userdb.conn() as c:
        o1, o2, new = {}, {}, []
        rewards._award(c, uid, o1, "warm_paws", new)
        rewards._award(c, uid, o2, "warm_paws", new)       # a second request that hadn't seen the first
        assert ids(new) == ["warm_paws"]
        assert rewards.paw_balance(c, uid) == 40


# ── Nap Day ────────────────────────────────────────────────────────────────────
def test_nap_day_earned_every_seven_days_and_used(client, user, clock):
    uid, h = user
    start = D - timedelta(days=10)
    for i in range(7):                                   # study 7 days, opening the app each day
        clock(start + timedelta(days=i))
        studied(uid, start + timedelta(days=i))
        client.get("/me", headers=h)
    assert counter(uid, "naps") == 1
    missed = start + timedelta(days=7)                   # skip a day
    clock(missed + timedelta(days=1))
    me = client.get("/me", headers=h).json()
    assert me["rewards"]["nap_used"] == missed.isoformat()
    assert me["streak"]["current"] == 8 and me["rewards"]["naps"] == 0 and me["rewards"]["rescue"] is None


def test_naps_are_capped(client, user, clock):
    uid, h = user
    with userdb.conn() as c:
        rewards._set(c, uid, "naps", 2)
    studied(uid, *run_of(D, 14))
    client.get("/me", headers=h)
    assert counter(uid, "naps") == 2


def test_two_missed_days_lose_the_streak(client, user, clock):
    uid, h = user
    studied(uid, *run_of(D - timedelta(days=3), 10))
    with userdb.conn() as c:
        rewards._set(c, uid, "naps", 1)
    me = client.get("/me", headers=h).json()
    assert me["streak"]["current"] == 0 and me["rewards"]["rescue"] is None and me["rewards"]["naps"] == 1


# ── Rescue challenges ──────────────────────────────────────────────────────────
@pytest.mark.parametrize("length,tier,need,secs", [(3, "quick", 1, 10), (10, "flash", 2, 5),
                                                    (40, "triple", 3, 10), (120, "dragon", 3, 5)])
def test_rescue_tier_follows_streak_length(client, user, clock, length, tier, need, secs):
    uid, h = user
    studied(uid, *run_of(D - timedelta(days=2), length))
    r = client.get("/me", headers=h).json()["rewards"]["rescue"]
    assert (r["tier"], r["need"], r["time_limit"], r["streak"]) == (tier, need, secs, length)


def test_one_day_streak_has_no_rescue(client, user, clock):
    uid, h = user
    studied(uid, D - timedelta(days=2))
    assert client.get("/me", headers=h).json()["rewards"]["rescue"] is None


def test_flash_rescue_by_playing(client, user, clock):
    uid, h = user
    studied(uid, *run_of(D - timedelta(days=2), 10))
    assert client.get("/me", headers=h).json()["rewards"]["rescue"]["tier"] == "flash"
    r = play_quiz(client, h, right=7, secs=5)             # 70%: doesn't count
    assert r["rewards"]["rescue"]["done"] == 0
    r = play_quiz(client, h, right=9, secs=10)            # Speed Mode, not Flash: doesn't count
    assert r["rewards"]["rescue"]["done"] == 0
    r = play_quiz(client, h, right=8, secs=5)
    assert r["rewards"]["rescue"]["done"] == 1
    r = play_quiz(client, h, right=9, secs=5)
    assert "rescued" in ids(r["new_badges"]) and "phoenix_cat" in ids(r["new_badges"])
    assert r["rewards"]["rescue"] is None
    me = client.get("/me", headers=h).json()
    assert me["streak"]["current"] == 12                  # 10 + the saved day + today


def test_triple_trial_needs_different_modes(client, user, clock):
    uid, h = user
    studied(uid, *run_of(D - timedelta(days=2), 40))
    client.get("/me", headers=h)
    play_quiz(client, h, secs=10, mode="meaning")
    r = play_quiz(client, h, secs=10, mode="meaning")
    assert r["rewards"]["rescue"]["done"] == 1 and r["rewards"]["rescue"]["modes_done"] == ["meaning"]
    play_quiz(client, h, secs=10, mode="reverse")
    r = play_quiz(client, h, secs=10, mode="reading")
    assert "rescued" in ids(r["new_badges"])


def test_dragon_gate_also_needs_reviews_cleared(client, user, clock):
    uid, h = user
    studied(uid, *run_of(D - timedelta(days=2), 120))
    wid = client.get("/review/queue", headers=h).json()["items"][0]["word"]["id"]
    with userdb.conn() as c:
        c.execute("INSERT INTO cards(user_id, word_id, reps, ivl, ease, due, lapses, added) VALUES (?,?,2,3,2.5,?,0,?)",
                  (uid, wid, D.isoformat(), (D - timedelta(days=10)).isoformat()))
    client.get("/me", headers=h)
    for _ in range(3):
        r = play_quiz(client, h, right=9, secs=5)
    assert r["rewards"]["rescue"]["done"] == 3 and r["rewards"]["rescue"]["due"] == 1
    assert "rescued" not in ids(r["new_badges"])
    g = client.post("/review/grade", json={"word_id": wid, "grade": 3}, headers=h).json()
    assert {"rescued", "phoenix_cat", "dragon_cat"} <= set(ids(g["new_badges"]))


def test_pay_for_a_rescue(client, user, clock):
    uid, h = user
    studied(uid, *run_of(D - timedelta(days=2), 3))
    client.get("/me", headers=h)
    assert client.post("/rescue/pay", headers=h).status_code == 400       # 40 points (Warm Paws) < 120
    give_points(uid, 160)
    r = client.post("/rescue/pay", headers=h).json()
    assert r["ok"] and r["streak"]["current"] == 4
    assert ids(r["new_badges"]) == ["rescued"]                             # paying doesn't earn Phoenix
    assert r["paw"] == 40 + 160 - 120
    assert client.post("/rescue/pay", headers=h).status_code == 400       # nothing left to rescue


def test_one_rescue_a_week(client, user, clock):
    uid, h = user
    studied(uid, *run_of(D - timedelta(days=2), 5))
    client.get("/me", headers=h)
    give_points(uid, 100)
    assert client.post("/rescue/pay", headers=h).json()["ok"]
    studied(uid, D)                                        # study today, then miss tomorrow
    clock(D + timedelta(days=2))
    assert client.get("/me", headers=h).json()["rewards"]["rescue"] is None
    studied(uid, *[D + timedelta(days=i) for i in range(2, 7)])
    clock(D + timedelta(days=8))                           # a week later, the next miss can be rescued
    assert client.get("/me", headers=h).json()["rewards"]["rescue"]["tier"] == "quick"


def test_rescue_only_on_the_next_day(client, user, clock):
    uid, h = user
    studied(uid, *run_of(D - timedelta(days=2), 5))
    client.get("/me", headers=h)
    clock(D + timedelta(days=1))
    assert client.get("/me", headers=h).json()["rewards"]["rescue"] is None


def test_never_give_up(client, user, clock):
    uid, h = user
    studied(uid, *run_of(D - timedelta(days=2), 5))
    client.get("/me", headers=h)
    give_points(uid, 120)
    client.post("/rescue/pay", headers=h)
    studied(uid, D)
    d = client.get("/badges", headers=h).json()
    assert "never_give_up" not in d["owned"] and d["progress"]["never_give_up"] == {"value": 7, "goal": 8}
    clock(D + timedelta(days=1))
    studied(uid, D + timedelta(days=1))
    assert "never_give_up" in owned(client, h)


def test_reset_clears_rewards(client, user, clock):
    uid, h = user
    studied(uid, *run_of(D, 7))
    assert owned(client, h)
    client.post("/reset", headers=h)
    d = client.get("/badges", headers=h).json()
    assert d["owned"] == {} and d["paw"] == 0


# ── Streak reminders from the bot ──────────────────────────────────────────────
from conftest import TG_CALLS          # noqa: E402


@pytest.fixture
def at(monkeypatch):
    """at("20:30") sets the user's local clock time."""
    now = {"t": "12:00"}
    monkeypatch.setattr(userdb, "now_hhmm", lambda user: now["t"])
    def set_(t):
        now["t"] = t
    return set_


def bot_user(uid):
    with userdb.conn() as c:
        c.execute("UPDATE users SET chat_id=?, notify=1 WHERE user_id=?", (uid, uid))


def messages(client, uid):
    TG_CALLS.clear()
    assert client.get("/reminders/run?key=s3cret").json()["ok"]
    return [p["text"] for ep, p in TG_CALLS if ep == "sendMessage" and int(p["chat_id"]) == uid]


def test_reminders_need_the_key(client):
    assert client.get("/reminders/run").status_code == 403
    assert client.get("/reminders/run?key=nope").status_code == 403


def test_streak_at_risk_then_last_call(client, user, clock, at):
    uid, h = user
    client.get("/me", headers=h)
    bot_user(uid)
    studied(uid, *run_of(D - timedelta(days=1), 4))
    at("19:00")
    assert messages(client, uid) == []
    at("20:30")
    m = messages(client, uid)
    assert len(m) == 1 and "4-day" in m[0]
    assert messages(client, uid) == []                     # once a day
    at("23:10")
    m = messages(client, uid)
    assert len(m) == 1 and "Last hour" in m[0]
    assert messages(client, uid) == []


def test_no_reminder_after_studying(client, user, clock, at):
    uid, h = user
    client.get("/me", headers=h)
    bot_user(uid)
    studied(uid, *run_of(D, 4))
    at("23:30")
    assert messages(client, uid) == []


def test_no_reminder_when_turned_off(client, user, clock, at):
    uid, h = user
    client.get("/me", headers=h)
    bot_user(uid)
    with userdb.conn() as c:
        c.execute("UPDATE users SET notify=0 WHERE user_id=?", (uid,))
    studied(uid, *run_of(D - timedelta(days=1), 4))
    at("23:30")
    assert messages(client, uid) == []


def test_rescue_message_in_the_morning(client, user, clock, at):
    uid, h = user
    client.get("/me", headers=h)
    bot_user(uid)
    studied(uid, *run_of(D - timedelta(days=2), 5))
    at("07:00")
    assert messages(client, uid) == []
    at("09:00")
    m = messages(client, uid)
    assert len(m) == 1 and "save it today" in m[0] and "Speed Mode" in m[0] and "paw" not in m[0]


def test_nap_message_in_persian(client, user, clock, at):
    uid, h = user
    client.get("/me", headers=h)
    bot_user(uid)
    with userdb.conn() as c:
        c.execute("UPDATE users SET lang='fa' WHERE user_id=?", (uid,))
        rewards._set(c, uid, "naps", 1)
    studied(uid, *run_of(D - timedelta(days=2), 5))
    at("09:00")
    m = messages(client, uid)
    assert len(m) == 1 and "روز چرت" in m[0]


def test_home_counts_todays_quizzes(client, user):
    uid, h = user
    assert client.get("/me", headers=h).json()["today"]["quizzes"] == 0
    client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 5}, headers=h)
    for _ in range(5):
        right = next(c["text"] for c in userdb.load_quiz(uid)["current"]["choices"] if c["correct"])
        client.post("/quiz/answer", json={"answer": right}, headers=h)
    assert client.get("/me", headers=h).json()["today"]["quizzes"] == 1


def test_daily_reminder_from_the_first_run(client, user, clock, at):
    """The reminder time picked in the first run: one message a day until a streak takes over."""
    uid, h = user
    client.get("/me", headers=h)
    bot_user(uid)
    at("12:00")
    assert messages(client, uid) == []                     # no goal yet: old users get no new messages
    client.post("/onboard", json={"goal": "N5", "minutes": 15, "reminder": "19:00"}, headers=h)
    at("18:30")
    assert messages(client, uid) == []
    at("19:05")
    m = messages(client, uid)
    assert len(m) == 1 and "15 minutes" in m[0]
    assert messages(client, uid) == []                     # once a day
