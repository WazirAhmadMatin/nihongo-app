"""Channel gate: to use the bot and the app, people must be members of your channel.

The channel is DEFAULT_CHANNEL, or REQUIRED_CHANNEL = another @username (or its -100... id for a
private channel, together with REQUIRED_CHANNEL_URL = its invite link). The bot must be
an admin of that channel, or Telegram won't tell it who is a member.

A member is checked again at most every RECHECK seconds, so most requests don't wait
on Telegram. If Telegram can't answer (the bot isn't an admin, the network is down),
people are let in and the owner gets an alert: a broken setting must never lock everyone out.
"""
import json
import logging
import os
import time
import urllib.error
import urllib.parse
import urllib.request

import alerts
import userdb

log = logging.getLogger("channel")
RECHECK = 6 * 3600
MEMBER = {"creator", "administrator", "member"}


DEFAULT_CHANNEL = "@NihongoLandRN5"        # https://t.me/NihongoLandRN5


def channel() -> str:
    """REQUIRED_CHANNEL overrides the default; set it to an empty value to turn the gate off."""
    return os.environ.get("REQUIRED_CHANNEL", DEFAULT_CHANNEL).strip()


def url() -> str:
    c = channel()
    return os.getenv("REQUIRED_CHANNEL_URL", "").strip() or (f"https://t.me/{c[1:]}" if c.startswith("@") else "")


def enabled() -> bool:
    return bool(channel() and os.getenv("BOT_TOKEN"))


def info() -> dict:
    """What the app needs to show the join screen."""
    return {"code": "join", "channel": channel(), "url": url()}


def is_member_status(status: str | None, is_member: bool | None = None) -> bool:
    return status in MEMBER or (status == "restricted" and bool(is_member))


def _owner(uid: int) -> bool:
    return str(uid) == os.getenv("ADMIN_CHAT_ID", "").strip()


def _recent(uid: int) -> bool:
    with userdb.conn() as c:
        row = c.execute("SELECT member_at FROM users WHERE user_id=?", (uid,)).fetchone()
    return bool(row and row["member_at"] and time.time() - row["member_at"] < RECHECK)


def remember(uid: int, ok: bool) -> None:
    with userdb.conn() as c:
        c.execute("UPDATE users SET member_at=? WHERE user_id=?", (time.time() if ok else None, uid))


def _ask_telegram(uid: int, tries: int = 2) -> bool | None:
    """True/False from Telegram, or None when it couldn't say.
    A network blip on the server (e.g. "Cannot assign requested address") is tried once more
    before it counts as an error worth telling the owner about."""
    q = urllib.parse.urlencode({"chat_id": channel(), "user_id": uid})
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(f"https://api.telegram.org/bot{os.environ['BOT_TOKEN']}/getChatMember?{q}",
                                        timeout=4) as r:
                m = json.loads(r.read())["result"]
            return is_member_status(m.get("status"), m.get("is_member"))
        except urllib.error.HTTPError as e:
            body = e.read().decode(errors="replace")[:200]
            if "user not found" in body.lower() or "participant_id_invalid" in body.lower():
                return False
            alerts.report("channel gate", detail=f"getChatMember {channel()}: {e.code} {body} (is the bot an admin of the channel?)")
            return None
        except (urllib.error.URLError, OSError, TimeoutError) as e:
            if attempt + 1 < tries:
                time.sleep(0.4)
                continue
            alerts.report("channel gate", e, detail="network error twice in a row; the person was let in")
        except Exception as e:
            alerts.report("channel gate", e)
            return None
    return None


def check(uid: int, fresh: bool = False) -> bool:
    """May this person use the bot and the app?"""
    if not enabled() or _owner(uid):
        return True
    if not fresh and _recent(uid):
        return True
    ok = _ask_telegram(uid)
    if ok is None:
        return True                      # can't tell: let them in (the owner was alerted)
    remember(uid, ok)
    return ok
