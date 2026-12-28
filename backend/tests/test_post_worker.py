"""The channel's posts at the exact minute: booked in Vercel's queue in the hour before (post_worker.py)."""
import asyncio
import datetime as dt
import json
import os
import re
import subprocess
import sys
import tomllib

import pytest

import channel_posts as cp
import post_worker

BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def at(h, m=0, day=10):
    return dt.datetime(2027, 3, day, h, m, tzinfo=dt.timezone.utc)


@pytest.fixture
def sent(monkeypatch):
    """What would be left in the queue."""
    out = []

    class Queue:
        def __init__(self, token=None):
            self.token = token

        async def send(self, topic, payload, **options):
            out.append({"topic": topic, "payload": payload, "token": self.token, **options})

    monkeypatch.setattr(post_worker, "QueueClient", Queue)
    monkeypatch.setenv("REQUIRED_CHANNEL", "@NihongoLandRN5")
    return out


def test_a_run_in_the_hour_before_books_the_slot(sent):
    assert asyncio.run(post_worker.book("tok", at(22, 40))) == "2027-03-10@23"
    m = sent[0]
    assert m["token"] == "tok" and m["payload"]["at"] == at(23).timestamp()
    assert 1200 <= m["delay"] <= 1202 and m["retention"] > m["delay"] + cp.LATE


def test_nothing_to_book(sent, monkeypatch):
    assert asyncio.run(post_worker.book("tok", at(23, 5))) is None          # the next slot is hours away
    monkeypatch.setattr(cp, "PAUSE", (at(0), at(23, 30)))
    assert asyncio.run(post_worker.book("tok", at(22, 40))) is None         # paused by the owner
    monkeypatch.setenv("REQUIRED_CHANNEL", "")
    assert asyncio.run(post_worker.book("tok", at(1, 40, day=11))) is None  # no channel
    assert not sent


def test_every_slot_has_a_cron_that_books_it_and_one_that_catches_up():
    with open(os.path.join(BACKEND, "vercel.json"), encoding="utf-8") as f:
        runs = [c["schedule"].split()[:2] for c in json.load(f)["crons"] if c["path"] == "/channel-posts/run"]
    for h in cp.hours():
        assert ["0", str((h - 1) % 24)] in runs and any(int(m) > 0 and int(x) == h for m, x in runs)
        assert cp.next_slot(at((h - 1) % 24, 0))[1].hour == cp.next_slot(at((h - 1) % 24, 59))[1].hour == h


def test_the_message_posts_and_a_failure_is_tried_again(client, monkeypatch):
    calls = []

    async def run(bot):
        calls.append(bot.token)
        if len(calls) == 1:
            raise RuntimeError("Telegram is away")

    class FakeBot:
        def __init__(self, token):
            self.token = token

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            pass

    monkeypatch.setattr("telegram.Bot", FakeBot)
    monkeypatch.setattr(cp, "run", run)
    message = {"slot": "x", "at": dt.datetime.now(dt.timezone.utc).timestamp() - 1}
    with pytest.raises(RuntimeError):
        asyncio.run(post_worker.post_due(message))
    asyncio.run(post_worker.post_due(message))
    assert calls == ["123:TEST"] * 2


def test_the_queue_failing_does_not_stop_the_run(client, monkeypatch):
    async def book(token):
        raise RuntimeError("no queue")
    monkeypatch.setattr(post_worker, "book", book)
    r = client.get("/channel-posts/run?key=s3cret")
    assert r.status_code == 200 and r.json()["booked"] is None


def test_vercel_and_the_tests_install_the_same_packages():
    with open(os.path.join(BACKEND, "pyproject.toml"), "rb") as f:
        there = tomllib.load(f)["project"]["dependencies"]
    with open(os.path.join(BACKEND, "requirements.txt"), encoding="utf-8") as f:
        here = [x.strip() for x in f if re.match(r"\w", x)]
    assert there == here


def test_the_bots_token_stays_out_of_the_logs():
    """In a process of its own, as on Vercel: httpx writes every address it calls at INFO, token included."""
    code = "import logging, post_worker; print(logging.getLogger('httpx').isEnabledFor(logging.INFO))"
    code = "import logging; logging.basicConfig(level=logging.INFO); " + code
    assert subprocess.run([sys.executable, "-c", code], cwd=BACKEND, capture_output=True, text=True).stdout.strip() == "False"
