"""Light usage numbers for the owner's /admin: who opens the app, who comes back, and where people tap.

Two small tables, kept far below the free database's size:
  visits(user_id, day)                  one row per person per day they open the app
  taps(user_id, ts, day, name, detail)  screens opened and buttons tapped; older than KEEP_DAYS is deleted
Nothing typed by the user is stored: only screen names and button labels.
"""
import re
import time
from collections import Counter
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import userdb
from userdb import conn

KEEP_DAYS = 60
PER_CALL = 40                 # taps in one request
PER_DAY = 400                 # taps kept per user per day (enough for real use, stops a runaway loop)
NAME = re.compile(r"^[a-z][a-z0-9_]{0,23}$")


def _schema():
    big = "BIGINT" if userdb.IS_PG else "INTEGER"
    flt = "DOUBLE PRECISION" if userdb.IS_PG else "REAL"
    with conn() as c:
        c.execute(f"CREATE TABLE IF NOT EXISTS visits (user_id {big}, day TEXT, PRIMARY KEY (user_id, day))")
        c.execute(f"CREATE TABLE IF NOT EXISTS taps (user_id {big}, ts {flt}, day TEXT, name TEXT, detail TEXT)")
        c.execute("CREATE INDEX IF NOT EXISTS ix_taps_day ON taps(day)")


_schema()


def today() -> str:
    return datetime.now(ZoneInfo(userdb.DEFAULT_TZ)).date().isoformat()


def visit(uid: int) -> None:
    with conn() as c:
        c.execute("INSERT INTO visits(user_id, day) VALUES (?,?) ON CONFLICT(user_id, day) DO NOTHING", (uid, today()))


def _clean(s, n) -> str:
    s = re.sub(r"\s+", " ", str(s or "")).strip()
    return s[:n]


def record(uid: int, items: list) -> int:
    """Save a batch of {name, detail} from the app. Returns how many were kept."""
    day, now = today(), time.time()
    rows = []
    for it in (items or [])[:PER_CALL]:
        name = str((it or {}).get("name", ""))
        if NAME.match(name):
            rows.append((uid, now, day, name, _clean(it.get("detail"), 48)))
    if not rows:
        return 0
    with conn() as c:
        have = (c.execute("SELECT count(*) FROM taps WHERE user_id=? AND day=?", (uid, day)).fetchone() or [0])[0]
        rows = rows[:max(0, PER_DAY - have)]
        for r in rows:
            c.execute("INSERT INTO taps(user_id, ts, day, name, detail) VALUES (?,?,?,?,?)", r)
        # once a day: forget old taps (keeps the free database small)
        if c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, ?, 1) ON CONFLICT(user_id, key) DO NOTHING "
                     "RETURNING key", (f"prune:taps:{day}",)).fetchone():
            old = (date.fromisoformat(day) - timedelta(days=KEEP_DAYS)).isoformat()
            c.execute("DELETE FROM taps WHERE day < ?", (old,))
            c.execute("DELETE FROM counters WHERE user_id=-1 AND key LIKE ? AND key < ?", ("prune:taps:%", f"prune:taps:{old}"))
    return len(rows)


def numbers() -> dict:
    """Open, come back, run out of hearts, and where they go — for /admin."""
    d = date.fromisoformat(today())
    tz = ZoneInfo(userdb.DEFAULT_TZ)
    day = lambda x: x.isoformat()
    week = day(d - timedelta(days=6))
    with conn() as c:
        one = lambda sql, *a: (c.execute(sql, a).fetchone() or [0])[0] or 0
        out = {
            "open_today": one("SELECT count(*) FROM visits WHERE day=?", day(d)),
            "open_week": one("SELECT count(DISTINCT user_id) FROM visits WHERE day>=?", week),
            "hearts_out": one("SELECT count(*) FROM users WHERE hearts_day=? AND hearts=0", day(d)),
        }
        # new users per day (last 7 days) and whether they came back
        joined = {}
        for r in c.execute("SELECT user_id, created_at FROM users WHERE created_at >= ?",
                           (datetime(d.year, d.month, d.day, tzinfo=tz).timestamp() - 30 * 86400,)):
            joined[r["user_id"]] = datetime.fromtimestamp(r["created_at"], tz).date()
        seen = {}
        if joined:
            for r in c.execute("SELECT user_id, day FROM visits WHERE day >= ?", (day(d - timedelta(days=30)),)):
                if r["user_id"] in joined:
                    seen.setdefault(r["user_id"], set()).add(date.fromisoformat(r["day"]))
        out["new_by_day"] = [(day(d - timedelta(days=k)), sum(1 for j in joined.values() if j == d - timedelta(days=k)))
                             for k in range(6, -1, -1)]
        d1 = [u for u, j in joined.items() if j <= d - timedelta(days=1)]
        d7 = [u for u, j in joined.items() if j <= d - timedelta(days=7)]
        out["back_d1"] = (sum(1 for u in d1 if joined[u] + timedelta(days=1) in seen.get(u, ())), len(d1))
        out["back_d7"] = (sum(1 for u in d7 if any(s >= joined[u] + timedelta(days=7) for s in seen.get(u, ()))), len(d7))
        rows = c.execute("SELECT name, detail, user_id FROM taps WHERE day>=?", (week,)).fetchall()
    screens = Counter(r["detail"] for r in rows if r["name"] == "screen")
    taps = Counter(r["detail"] for r in rows if r["name"] == "tap")
    out["screens"] = screens.most_common(8)
    out["taps"] = taps.most_common(10)
    out["tappers"] = len({r["user_id"] for r in rows})
    return out
