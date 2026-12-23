"""The daily backup: every learner's progress in one file, sent by the bot to the owner's own chat.

Neon's free plan can only go back 6 hours, and only while the Neon project itself still exists. This copy
lives outside Neon, so progress survives a bad migration noticed days later, or a lost database.

  • Vercel's cron calls /backup/run once a day; the 30-minute reminder run makes one if that didn't happen.
  • Needs BOT_TOKEN and ADMIN_CHAT_ID (the owner's own id: a group is refused, the file holds names).
  • A backup that fails is reported to the owner (alerts.py) and tried again after RETRY hours;
    /admin shows when the last one was sent.
  • Tables come from userdb.SCHEMA, so a new table is saved without a change here.
  • Put one back into a new, empty database with tools/restore_backup.py.

The file is gzipped JSON lines: a header, then for each table its name, columns and number of rows,
followed by the rows.
"""
import gzip, io, json, logging, os, re, time
from contextlib import contextmanager
from datetime import datetime, timezone

import alerts, userdb

log = logging.getLogger("backup")
FORMAT = "nihongo-backup-1"
REFILLED = {"gif_stock", "ai_cache", "anime_cache"}      # kept only for speed: the app fills them again
TABLES = [t for t in re.findall(r"CREATE TABLE IF NOT EXISTS (\w+)", userdb.SCHEMA) if t not in REFILLED]
CRON_AFTER = 12                    # hours since the last backup before the daily cron makes another
SPARE_AFTER = 26                   # ... and before the 30-minute run steps in for it
RETRY = 3                          # hours to wait after a try that failed
MAX_BYTES = 49_000_000             # Telegram takes files up to 50 MB from a bot


@contextmanager
def _own(snapshot: bool = False):
    """A transaction of our own, apart from the request's. snapshot: every table as it was at one moment."""
    userdb._ready()                         # a server that has just started may still have tables to set up
    if userdb.IS_PG:
        with userdb._get_pool().connection() as raw:
            if snapshot:
                raw.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            yield userdb._PG(raw)
        return
    c = userdb._sqlite()
    try:
        if snapshot:
            c.execute("BEGIN")
        yield c
        c.commit()
    finally:
        c.close()


def dump() -> tuple[bytes, dict]:
    """The file, and how many rows each table has in it"""
    buf, counts = io.BytesIO(), {}
    with gzip.open(buf, "wt", encoding="utf-8") as f, _own(snapshot=True) as c:
        line = lambda x: f.write(json.dumps(x, ensure_ascii=False, separators=(",", ":")) + "\n")
        line({"format": FORMAT, "made": datetime.now(timezone.utc).isoformat(timespec="seconds"), "tables": TABLES})
        for table in TABLES:
            cur = c.execute(f"SELECT * FROM {table}")
            cols = [d[0] for d in cur.description]
            rows = cur.fetchall()
            counts[table] = len(rows)
            line({"table": table, "columns": cols, "rows": len(rows)})
            for r in rows:
                line(list(r))
    return buf.getvalue(), counts


def _owner() -> str | None:
    chat = os.getenv("ADMIN_CHAT_ID", "").strip()
    return chat if chat.isdigit() and os.getenv("BOT_TOKEN") else None       # a group's id starts with "-"


def _claim(after: float) -> bool:
    """Is a backup due, and are we the one making it? (two runs can arrive together)"""
    now = int(time.time())
    with _own() as c:
        last = c.execute("SELECT value FROM counters WHERE user_id=-1 AND key='backup:last'").fetchone()
        if last and now - last[0] < after * 3600:
            return False
        return c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, 'backup:try', ?) "
                         "ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value WHERE counters.value <= ? "
                         "RETURNING value", (now, now - RETRY * 3600)).fetchone() is not None


def run(after: float) -> str:
    """Make and send the backup if the last one is older than `after` hours. Never raises.
    The answer ends up in a public GitHub log, so it says only: sent, not due, failed or off."""
    if not _owner():
        return "off"
    try:
        userdb.commit_now()                 # give the request's own transaction back before the slow part
        if not _claim(after):
            return "not due"
        import share
        data, counts = dump()
        if len(data) > MAX_BYTES:
            raise RuntimeError("the backup is too big for Telegram")
        day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        text = (f"💾 Backup: {counts['users']} users, {counts['cards']} cards.\n"
                "Holds names and progress: don't share it or put it on GitHub.")
        if not share.send_file(_owner(), data, text, f"nihongo_backup_{day}.jsonl.gz", "application/gzip"):
            raise RuntimeError("Telegram didn't take the file")
        with _own() as c:
            c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, 'backup:last', ?) "
                      "ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value", (int(time.time()),))
        return "sent"
    except Exception as e:
        alerts.report("daily backup", e, detail=f"No backup was made. Next try in {RETRY} hours.")
        return "failed"


def restore(data: bytes) -> dict:
    """Put a backup into the new, empty database userdb points at (tools/restore_backup.py). All or nothing.
    Refuses a database that has users: a restore never writes over anyone's progress."""
    with gzip.open(io.BytesIO(data), "rt", encoding="utf-8") as f:      # a damaged file fails here, before any change
        lines = [json.loads(x) for x in f]
    if not lines or not isinstance(lines[0], dict) or lines[0].get("format") != FORMAT:
        raise ValueError("This is not a Nihongo backup file.")
    parts, at = [], 1
    while at < len(lines):
        head, rows = lines[at], lines[at + 1:at + 1 + lines[at]["rows"]]
        if len(rows) != head["rows"]:
            raise ValueError("The backup file is incomplete.")
        parts.append((head["table"], head["columns"], rows))
        at += 1 + len(rows)
    if [p[0] for p in parts] != lines[0]["tables"] or any(len(r) != len(cols) for _, cols, rows in parts for r in rows):
        raise ValueError("The backup file is incomplete.")
    userdb.init()
    counts = {}
    with _own() as c:
        if c.execute("SELECT 1 FROM users LIMIT 1").fetchone():
            raise ValueError("This database already has users in it. Restore into a new, empty one.")
        c.execute("DELETE FROM counters")       # init's own marks: the backup brings the ones that belong to its data
        for table, cols, rows in parts:
            if table not in TABLES or not all(re.fullmatch(r"\w+", x) for x in cols):
                raise ValueError(f"Unknown table in the backup: {table}")
            sql = f"INSERT INTO {table}({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})"
            if userdb.IS_PG:
                with c.raw.cursor() as cur:
                    cur.executemany(sql.replace("?", "%s"), rows)
            else:
                c.executemany(sql, rows)
            counts[table] = c.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
            if counts[table] != len(rows):
                raise RuntimeError(f"{table}: {counts[table]} rows arrived, the backup has {len(rows)}")
            if userdb.IS_PG and "id" in cols:   # new rows must get numbers after the restored ones
                c.execute(f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), "
                          f"(SELECT coalesce(max(id), 0) + 1 FROM {table}), false)")
    userdb.init()                               # an older backup: run the data moves it hasn't had yet
    return counts


def last() -> float | None:
    with userdb.conn() as c:
        row = c.execute("SELECT value FROM counters WHERE user_id=-1 AND key='backup:last'").fetchone()
    return row[0] if row else None
