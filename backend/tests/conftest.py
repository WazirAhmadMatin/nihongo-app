"""Shared test setup.

Runs against a throwaway SQLite file by default. Set DATABASE_URL to run the same
tests against Postgres (GitHub Actions does both).
Telegram is never contacted: the bot's HTTP layer is replaced by FakeTG.
"""
import hashlib, hmac, json, os, random, sys, tempfile, time
from urllib.parse import urlencode

import pytest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)

os.environ["BOT_TOKEN"] = "123:TEST"
os.environ["CRON_SECRET"] = "s3cret"
os.environ["WEBAPP_URL"] = "https://example-app.vercel.app"
os.environ.pop("DEV_MODE", None)
os.environ.pop("ADMIN_CHAT_ID", None)
if not os.getenv("DATABASE_URL"):
    os.environ["USER_DB"] = os.path.join(tempfile.mkdtemp(), "users.sqlite")

from fastapi.testclient import TestClient     # noqa: E402
from telegram.request import BaseRequest      # noqa: E402
import bot, main                              # noqa: E402
import userdb                                 # noqa: E402

# Most tests answer wrong on purpose: give them hearts enough (test_hearts sets the real number)
userdb.HEARTS_MAX = 1_000_000
os.environ["REQUIRED_CHANNEL"] = ""           # the channel gate is off in tests (test_channel turns it on)

TG_CALLS: list[tuple[str, dict]] = []         # every Bot API call the bot tried to make
TG_BLOCKED: set[int] = set()                   # chats that "blocked the bot": sendMessage answers 403


class FakeTG(BaseRequest):
    """Answers Bot API calls locally with plausible results."""
    async def initialize(self): pass
    async def shutdown(self): pass

    @property
    def read_timeout(self): return 5

    async def do_request(self, url, method, request_data=None, **kw):
        ep = url.rsplit("/", 1)[-1]
        p = request_data.parameters if request_data else {}
        TG_CALLS.append((ep, p))
        if ep == "sendMessage" and p.get("chat_id") in TG_BLOCKED:
            return 403, json.dumps({"ok": False, "error_code": 403,
                                    "description": "Forbidden: bot was blocked by the user"}).encode()
        msg = {"message_id": len(TG_CALLS), "date": int(time.time()),
               "chat": {"id": p.get("chat_id", 1), "type": "private"}}
        opts = [{"text": o if isinstance(o, str) else o.get("text", ""), "voter_count": 0,
                 "persistent_id": str(i)} for i, o in enumerate(p.get("options", []))]
        res = {"getMe": {"id": 1, "is_bot": True, "first_name": "B", "username": "b_bot"},
               "sendMessage": {**msg, "text": p.get("text", "")},
               "sendPhoto": {**msg, "caption": p.get("caption", ""),
                             "photo": [{"file_id": "P", "file_unique_id": "P", "width": 1280, "height": 960}]},
               "sendAnimation": {**msg, "caption": p.get("caption", ""),
                                 "animation": {"file_id": "A", "file_unique_id": "A", "width": 960, "height": 720, "duration": 3}},
               "sendDocument": {**msg, "caption": p.get("caption", ""),
                                "document": {"file_id": "D", "file_unique_id": "D", "file_name": "x.json"}},
               "sendPoll": {**msg, "poll": {"id": f"poll{len(TG_CALLS)}", "question": p.get("question", ""),
                            "options": opts, "total_voter_count": 0, "is_closed": False,
                            "is_anonymous": False, "type": "quiz", "allows_multiple_answers": False,
                            "allows_revoting": False, "members_only": False}},
               "getWebhookInfo": {"url": "https://x/telegram/webhook", "has_custom_certificate": False,
                                  "pending_update_count": 0},
               }.get(ep, True)
        return 200, json.dumps({"ok": True, "result": res}).encode()


_orig_builder = bot.ApplicationBuilder


class _Builder:
    def __init__(self):
        self.b = _orig_builder().request(FakeTG()).get_updates_request(FakeTG())

    def __getattr__(self, name):
        f = getattr(self.b, name)
        def chain(*a, **k):
            f(*a, **k)
            return self
        return chain

    def build(self):
        return self.b.build()


bot.ApplicationBuilder = _Builder


def init_data(uid: int, name: str = "Tester") -> str:
    """Signed Telegram initData, exactly as the Mini App sends it."""
    pairs = {"auth_date": str(int(time.time())), "user": json.dumps({"id": uid, "first_name": name})}
    check = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret = hmac.new(b"WebAppData", os.environ["BOT_TOKEN"].encode(), hashlib.sha256).digest()
    pairs["hash"] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    return urlencode(pairs)


@pytest.fixture(scope="session")
def client():
    return TestClient(main.app)


@pytest.fixture
def user():
    """A fresh user id (bigger than 32 bits, like real Telegram ids) and its auth headers.
    Every level is open for it, so tests can use N3–N1 (see `locked_user` for a brand-new one)."""
    import userdb
    uid = 7_000_000_000 + random.randint(1, 999_999_999)
    userdb.ensure_user(uid, "Tester")
    with userdb.conn() as c:
        c.execute("UPDATE users SET unlocked=? WHERE user_id=?", (",".join(userdb.LADDER), uid))
    return uid, {"X-Telegram-Init-Data": init_data(uid)}


@pytest.fixture
def locked_user():
    """A brand-new user: only N5 is open."""
    uid = 7_000_000_000 + random.randint(1, 999_999_999)
    return uid, {"X-Telegram-Init-Data": init_data(uid)}
