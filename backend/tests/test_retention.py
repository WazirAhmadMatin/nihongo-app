"""Retention analysis (retention.py), the owner's dashboard endpoint and /export."""
import json
from datetime import date, timedelta

import pytest

import retention
import userdb
from test_bot import replies_to, update

TODAY = date(2026, 12, 15)


def u(join_ago, active, first=(), channel=True, opened=True, lesson=True):
    return {"id": f"u{join_ago}{len(active)}{first}", "join": (TODAY - timedelta(days=join_ago)).isoformat(),
            "channel": channel, "opened": opened, "lesson": lesson, "active": list(active),
            "blocked": False, "first": list(first)}


def test_wilson_and_tests():
    lo, hi = retention.wilson(5, 10)
    assert 0.23 < lo < 0.24 and 0.76 < hi < 0.77
    assert retention.wilson(0, 0) == (0.0, 0.0)
    assert retention.two_prop_p(50, 100, 50, 100) == pytest.approx(1.0)
    assert retention.two_prop_p(90, 100, 10, 100) < 1e-6
    assert retention.two_prop_p(1, 0, 1, 2) is None


def test_kaplan_meier_matches_hand_calculation():
    # 4 users: churn at 1, censored at 2, churn at 3, censored at 5
    km = retention.kaplan_meier([(1, True), (2, False), (3, True), (5, False)])
    assert km[0] == (0, 1.0, 4)
    assert km[1] == (1, pytest.approx(0.75), 4)
    assert km[2] == (3, pytest.approx(0.375), 2)        # 0.75 × (1 − 1/2)
    assert retention.logrank_p([(1, True)] * 5, [(9, False)] * 5) < 0.05
    assert retention.logrank_p([(1, False)], [(2, False)]) is None


def test_funnel_only_counts_users_old_enough():
    users = [u(40, [0, 1, 8, 31]), u(10, [0, 1]), u(3, [0]), u(0, [], lesson=False, opened=False, channel=False)]
    f = {s["step"]: s for s in retention.funnel(users, TODAY)}
    assert f["Started the bot"]["users"] == 4
    assert f["Joined the channel"]["users"] == 3
    assert f["First lesson"]["users"] == 3
    assert (f["Came back (day 1+)"]["users"], f["Came back (day 1+)"]["of"]) == (2, 3)     # the day-0 user isn't counted
    assert (f["Still here day 7+"]["users"], f["Still here day 7+"]["of"]) == (1, 2)
    assert (f["Still here day 30+"]["users"], f["Still here day 30+"]["of"]) == (1, 1)


def test_cohorts_lifetimes_and_features():
    users = [u(20, [0, 1, 7, 14], first=["review"]), u(20, [0], first=["quiz"]),
             u(9, [0, 8], first=["review"]), u(9, [0, 1], first=["quiz"])]
    co = retention.cohorts(users, TODAY)
    assert [c["size"] for c in co] == [2, 2]
    assert co[0]["weeks"][0]["rate"] == 1.0 and co[0]["weeks"][1]["rate"] == 0.5
    lt = dict(enumerate(retention.lifetimes(users, TODAY)))
    assert lt[0] == (20, False)          # last active 6 days ago: still at risk, censored at age 20
    assert lt[1] == (0, True)                                  # quiet since day 0: churned
    feats = {f["key"]: f for f in retention.features(users, TODAY)}
    assert feats["review"]["with"]["rate"] == 1.0 and feats["review"]["without"]["rate"] == 0.0
    assert feats["review"]["lift"] == 1.0
    assert retention.features(users, TODAY)[0]["key"] == "review"          # biggest lift first


def test_survival_splits_at_the_redesign():
    users = [u(30, [0]), u(30, [0, 1, 2]), u(2, [0, 1]), u(1, [0])]
    s = retention.survival(users, TODAY, TODAY.isoformat())
    assert s["n"] == {"before": 4, "after": 0}
    s = retention.survival(users, TODAY, (TODAY - timedelta(days=5)).isoformat())
    assert s["n"] == {"before": 2, "after": 2} and s["churned"] == 2
    assert s["before"][-1]["s"] == 0.0 and s["median_days"] is not None


def test_hardest_words_are_shrunk_towards_the_average():
    # (word, tries, right): 5/5 missed is less sure than 95/100 missed, and 1 try isn't ranked at all
    words = [("N5-0001", 1, 0), ("N5-0002", 5, 0), ("N5-0003", 100, 5), ("N5-0004", 400, 390)]
    h = retention.hardest(words)
    assert [w["id"] for w in h] == ["N5-0003", "N5-0002", "N5-0004"]
    assert h[1]["miss_rate"] == 1.0 and h[1]["score"] < h[0]["score"]


def test_dataset_is_pseudonymous_and_analyzable(user):
    uid, _ = user
    userdb.ensure_user(uid, "Secret Name", "secret_handle")
    userdb.record_quiz(uid, "N5-0001", False, "quiz:meaning")
    data = retention.dataset(salt="x")
    blob = json.dumps(data)
    assert str(uid) not in blob and "Secret Name" not in blob and "secret_handle" not in blob
    me = [x for x in data["users"] if x["id"] == retention.dataset(salt="x")["users"][0]["id"]]
    assert me and all(set(x) >= {"id", "join", "active", "first", "lesson"} for x in data["users"])
    out = retention.analyze(data)
    assert out["funnel"]["all"][0]["users"] == len(data["users"]) >= 1
    assert {"cohorts", "survival", "features", "usage", "hardest"} <= set(out)
    assert len(out["usage"]) == 30


def test_admin_stats_only_for_the_owner(client, user, monkeypatch):
    uid, h = user
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid + 1))
    assert client.get("/admin/stats", headers=h).status_code == 404
    assert client.get("/me", headers=h).json()["features"]["admin"] is False
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid))
    assert client.get("/me", headers=h).json()["features"]["admin"] is True
    r = client.get("/admin/stats", headers=h)
    assert r.status_code == 200
    d = r.json()
    assert d["funnel"]["all"][0]["step"] == "Started the bot" and "now" in d and d["redesign"]


def test_export_command_owner_only(client, user, monkeypatch):
    uid, _ = user
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid + 1))
    assert not [c for c in replies_to(client, update(901, "/export", uid)) if c[0] == "sendDocument"]
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid))
    sent = [p for ep, p in replies_to(client, update(902, "/export", uid)) if ep == "sendDocument"]
    assert sent and "pseudonymous" in sent[0]["caption"]
