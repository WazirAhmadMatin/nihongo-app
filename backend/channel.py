"""Channel gate: to use the bot and the app, people must be members of your channel.

The channel is DEFAULT_CHANNEL, or REQUIRED_CHANNEL = another @username (or its -100... id for a
private channel, together with REQUIRED_CHANNEL_URL = its invite link). The bot must be
an admin of that channel, or Telegram won't tell it who is a member.

A member is checked again at most every RECHECK seconds, so most requests don't wait
on Telegram. If Telegram can't answer (the bot isn't an admin, the network is down),
people are let in and the owner gets an alert: a broken setting must never lock everyone out.
A single network timeout is normal on serverless hosting, so it is only logged; the owner hears
about network trouble when it keeps happening (TROUBLE_ALERT failures within TROUBLE_WINDOW).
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
TROUBLE_WINDOW = 600                     # seconds
TROUBLE_ALERT = 3                        # network failures within the window before the owner hears
_trouble: list[float] = []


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


def network_trouble(e: BaseException) -> None:
    """Telegram didn't answer (timeout, connection error). Log it; alert only if it keeps happening.
    This is never an admin-rights problem: Telegram answers those with an error message."""
    now = time.time()
    _trouble[:] = [t for t in _trouble if now - t < TROUBLE_WINDOW] + [now]
    log.warning("channel gate: Telegram did not answer (%s: %s); the person was let in", type(e).__name__, e)
    if len(_trouble) >= TROUBLE_ALERT:
        alerts.report("channel gate", e, detail=f"Telegram did not answer {len(_trouble)} times in "
                      f"{TROUBLE_WINDOW // 60} min (network, not admin rights); people were let in")


def remember(uid: int, ok: bool) -> None:
    with userdb.conn() as c:
        c.execute("UPDATE users SET member_at=? WHERE user_id=?", (time.time() if ok else None, uid))


def _ask_telegram(uid: int, tries: int = 2) -> bool | None:
    """True/False from Telegram, or None when it couldn't say.
    A network blip on the server (e.g. "Cannot assign requested address", a timeout) is tried once
    more; if that fails too it goes to network_trouble, which alerts only when it keeps happening."""
    q = urllib.parse.urlencode({"chat_id": channel(), "user_id": uid})
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(f"https://api.telegram.org/bot{os.environ['BOT_TOKEN']}/getChatMember?{q}",
                                        timeout=4 if attempt == 0 else 7) as r:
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
            network_trouble(e)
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


# ── What the join screen shows: the real member count and the channel's latest posts ──
MEMBERS_EVERY = 3600                     # ask Telegram for the member count at most once an hour
_members = {"n": None, "at": 0.0}


def members() -> int | None:
    """The channel's member count (Telegram's getChatMemberCount), or None if it can't be had."""
    if not enabled():
        return None
    if _members["n"] is not None and time.time() - _members["at"] < MEMBERS_EVERY:
        return _members["n"]
    q = urllib.parse.urlencode({"chat_id": channel()})
    try:
        with urllib.request.urlopen(f"https://api.telegram.org/bot{os.environ['BOT_TOKEN']}/getChatMemberCount?{q}",
                                    timeout=3) as r:
            _members.update(n=int(json.loads(r.read())["result"]), at=time.time())
    except Exception as e:
        log.info("member count failed: %s", e)
        _members["at"] = time.time() - MEMBERS_EVERY + 300          # try again in 5 minutes
    return _members["n"]


def log_post(kind: str, ref: str) -> None:
    """Remember a channel post (channel_posts.run) for the join screen's previews."""
    with userdb.conn() as c:
        c.execute("INSERT INTO channel_log(at, kind, ref) VALUES (?,?,?)", (time.time(), kind, str(ref or "")[:200]))


def _show(kind: str, ref: str) -> dict | None:
    import vocab
    first = (ref or "").split(",")[0]
    w = vocab.BY_ID.get(first)
    if kind == "kanji" and first:
        return {"kind": "kanji", "big": first}
    if kind == "phrase":
        import channel_posts
        p = next((x for x in channel_posts.phrases() if x["id"] == first), None)
        return p and {"kind": "phrase", "big": p["phrase"], "reading": p.get("reading", ""), "en": p.get("meaning", ""),
                      "fa": ""}
    if w:
        return {"kind": kind, "big": w["kanji"], "reading": w["reading"], "en": w["english"], "fa": w.get("persian") or ""}
    return None


def preview(limit: int = 6) -> dict:
    """The join screen's data: channel name and link, real member count, the latest posts."""
    with userdb.conn() as c:
        rows = c.execute("SELECT at, kind, ref FROM channel_log ORDER BY id DESC LIMIT ?", (limit * 2,)).fetchall()
    posts = []
    for r in rows:
        x = _show(r["kind"], r["ref"])
        if x:
            posts.append({**x, "at": r["at"]})
        if len(posts) == limit:
            break
    return {"channel": channel(), "url": url(), "members": members(), "posts": posts}
