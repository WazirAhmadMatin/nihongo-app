"""A made-up dataset in the same shape as the bot's /export file, so the notebook runs without real data.

Every number this produces is SIMULATED. The behaviour is planted on purpose (reviewing cards on
day 0–1 and the new first run both raise the chance of coming back) so you can check that the
analysis finds what was planted. Never quote results from this file as findings about the app.

    python analysis/synthetic.py > analysis/data/demo.json
"""
import json
import random
import sys
from datetime import date, timedelta

FEATURES = ["review", "quiz", "bot_quiz", "kana", "kanji", "deep", "goal", "fa", "notify"]


def make(n=600, today=date(2026, 12, 15), redesign="2026-12-15", days=90, seed=7) -> dict:
    rnd = random.Random(seed)
    users = []
    for i in range(n):
        join = today - timedelta(days=int(rnd.triangular(0, days, days * 0.3)))
        after = join.isoformat() >= redesign
        channel = rnd.random() < 0.72
        opened = channel and rnd.random() < 0.9
        lesson = opened and rnd.random() < (0.85 if after else 0.62)
        first = []
        if lesson:
            p = {"review": .55, "quiz": .45, "bot_quiz": .25, "kana": .35, "kanji": .2, "deep": .3,
                 "goal": .9 if after else 0, "fa": .4, "notify": .8}
            first = [f for f in FEATURES if rnd.random() < p[f]]
        # daily chance of coming back, shaped by what they did first
        stick = 0.0
        if lesson:
            stick = .18 + .14 * ("review" in first) + .06 * ("deep" in first) + .05 * ("notify" in first) \
                    + .04 * ("kana" in first) + .08 * after
        active = [0] if opened else []
        age = (today - join).days
        alive = lesson
        for d in range(1, age + 1):
            if not alive:
                break
            if rnd.random() < 0.02 + 0.12 * (1 - stick) ** 2:     # leaves for good
                alive = False
            elif rnd.random() < stick * 1.6:
                active.append(d)
        users.append({"id": f"demo{i:04d}", "join": join.isoformat(), "channel": channel, "opened": opened,
                      "lesson": lesson, "active": active, "blocked": rnd.random() < .05, "first": first})
    users.sort(key=lambda u: (u["join"], u["id"]))
    words = [(f"N5-{k:04d}", rnd.randint(3, 300), 0) for k in range(1, 400)]
    words = [(w, n, int(n * rnd.betavariate(8, 2))) for w, n, _ in words]
    return {"today": today.isoformat(), "redesign": redesign, "tracking_since": (today - timedelta(days=days)).isoformat(),
            "synthetic": True, "users": users, "words": words}


if __name__ == "__main__":
    json.dump(make(), sys.stdout)
