"""Error alerts: when something breaks, the bot sends a short message to the admin.

Turn it on by setting ADMIN_CHAT_ID (your own Telegram id; send /myid to the bot to
see it) next to BOT_TOKEN. Without it, errors are only written to the log.

The same problem is reported at most once every ALERT_EVERY seconds, so a broken
page that everyone opens can't flood your chat.
"""
import json
import logging
import os
import time
import traceback
import urllib.request

log = logging.getLogger("alerts")
ALERT_EVERY = 600                  # seconds between alerts about the same problem
MAX_PER_HOUR = 20                  # hard cap on all alerts together
_last: dict[str, float] = {}       # problem key -> when we last reported it
_sent: list[float] = []            # times of recent alerts


def enabled() -> bool:
    return bool(os.getenv("BOT_TOKEN") and os.getenv("ADMIN_CHAT_ID"))


def _send(text: str) -> None:
    """Send a plain message through the Telegram Bot API (short timeout, never raises)."""
    url = f"https://api.telegram.org/bot{os.environ['BOT_TOKEN']}/sendMessage"
    body = json.dumps({"chat_id": os.environ["ADMIN_CHAT_ID"], "text": text[:4000],
                       "disable_web_page_preview": True}).encode()
    req = urllib.request.Request(url, body, {"Content-Type": "application/json"})
    try:
        urllib.request.urlopen(req, timeout=4).read()
    except Exception as e:          # the alert itself must never break the app
        log.warning("could not send alert: %s", e)


def report(where: str, exc: BaseException | None = None, detail: str = "") -> bool:
    """Log the problem and, if alerts are on and it wasn't reported recently, message the admin.
    Returns True when a message was sent."""
    kind = type(exc).__name__ if exc else "Error"
    key = f"{where}|{kind}|{str(exc)[:80] if exc else detail[:80]}"
    if exc:
        log.error("%s: %s", where, "".join(traceback.format_exception(exc)).strip())
    else:
        log.error("%s: %s", where, detail)
    now = time.time()
    _sent[:] = [t for t in _sent if now - t < 3600]
    if not enabled() or now - _last.get(key, 0) < ALERT_EVERY or len(_sent) >= MAX_PER_HOUR:
        return False
    _last[key] = now
    _sent.append(now)
    lines = [f"⚠️ Nihongo error in {where}", f"{kind}: {exc}" if exc else detail]
    if exc:
        tb = traceback.extract_tb(exc.__traceback__)[-3:]       # last 3 frames are enough to find it
        lines += [f"  {os.path.basename(f.filename)}:{f.lineno} {f.name}" for f in tb]
    if detail and exc:
        lines.append(detail)
    _send("\n".join(lines))
    return True
