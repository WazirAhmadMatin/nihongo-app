"""
Per-user data: settings, spaced-repetition cards, review log, daily activity,
personal words, open quiz polls.

Storage:
  • DATABASE_URL set (postgres://…)  → Postgres, e.g. a free Neon database (use this on Vercel)
  • otherwise                         → SQLite file data/users.sqlite (set USER_DB to move it)
Used by both the API (main.py) and the bot (bot.py).
"""
import hashlib, json, os, re, sqlite3, threading, time
from contextlib import contextmanager, nullcontext
from contextvars import ContextVar
from datetime import date, datetime, timedelta
from typing import Optional
from zoneinfo import ZoneInfo

import boot
import items
import memory
import vocab

_BASE   = os.path.dirname(os.path.abspath(__file__))

# Local development: pick up env files. `neon deploy` / `neon env pull` write DATABASE_URL
# to .env.local (or .env) in the repo root; backend/.env is the older place.
try:
    from dotenv import load_dotenv
    for _f in (os.path.join(_BASE, ".env"), os.path.join(os.path.dirname(_BASE), ".env.local"),
               os.path.join(os.path.dirname(_BASE), ".env")):
        load_dotenv(_f, override=False)     # real environment variables always win
except ImportError:
    pass
DB_PATH = os.environ.get("USER_DB", os.path.join(_BASE, "data", "users.sqlite"))
DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
IS_PG = DATABASE_URL.startswith(("postgres://", "postgresql://"))
if not IS_PG and os.environ.get("VERCEL") and "USER_DB" not in os.environ:
    # Serverless file systems are read-only (except /tmp, which is wiped). Works, but nothing is kept:
    # set DATABASE_URL to a Postgres database (e.g. free Neon) to keep progress.
    DB_PATH = "/tmp/users.sqlite"
DEFAULT_TZ   = "Asia/Tokyo"
MASTERED_DAYS = 21          # interval at which a word counts as "mastered"
# Writes used to take this lock around each short transaction. With one transaction per
# request (request_scope) a process-wide lock would deadlock: request A holds it while
# waiting for a row that request B changed, and B waits for the lock to finish its own
# request. Postgres handles concurrent writers itself, and on SQLite each request takes
# the write lock up front (BEGIN IMMEDIATE), so the lock is no longer needed.
_lock = nullcontext()

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    user_id        {BIGINT} PRIMARY KEY,
    first_name     TEXT,
    username       TEXT,
    created_at     {FLOAT},
    level          TEXT    DEFAULT 'N4',
    new_per_day    INTEGER DEFAULT 10,
    word_time      TEXT    DEFAULT '08:00',
    reminder_time  TEXT    DEFAULT '20:00',
    notify         INTEGER DEFAULT 1,
    tz             TEXT    DEFAULT 'Asia/Tokyo',
    public_name    TEXT,
    exam_date      TEXT,
    chat_id        {BIGINT},
    last_word_day  TEXT,
    last_remind_day TEXT,
    lang           TEXT    DEFAULT 'en'
);
CREATE TABLE IF NOT EXISTS cards (
    user_id     {BIGINT},
    word_id     TEXT,
    kind        TEXT DEFAULT 'word',
    reps        INTEGER DEFAULT 0,
    ivl         {FLOAT} DEFAULT 0,
    ease        {FLOAT} DEFAULT 2.5,
    due         TEXT,
    lapses      INTEGER DEFAULT 0,
    added       TEXT,
    last_review {FLOAT},
    mastered    TEXT,
    locked      TEXT,
    stability   {FLOAT},
    difficulty  {FLOAT},
    PRIMARY KEY (user_id, word_id)
);
CREATE INDEX IF NOT EXISTS ix_cards_due ON cards(user_id, due);
CREATE TABLE IF NOT EXISTS reviews (
    id       {SERIAL},
    user_id  {BIGINT},
    word_id  TEXT,
    ts       {FLOAT},
    day      TEXT,
    kind     TEXT,
    grade    INTEGER,
    correct  INTEGER
);
CREATE INDEX IF NOT EXISTS ix_reviews_user ON reviews(user_id, day);
CREATE TABLE IF NOT EXISTS activity (
    user_id   {BIGINT},
    day       TEXT,
    reviews   INTEGER DEFAULT 0,
    correct   INTEGER DEFAULT 0,
    new_words INTEGER DEFAULT 0,
    PRIMARY KEY (user_id, day)
);
CREATE TABLE IF NOT EXISTS my_words (
    id         {SERIAL},
    user_id    {BIGINT},
    word       TEXT,
    reading    TEXT,
    meaning    TEXT,
    created_at {FLOAT}
);
CREATE TABLE IF NOT EXISTS quiz_sessions (
    user_id  {BIGINT} PRIMARY KEY,
    data     TEXT,
    updated  {FLOAT}
);
CREATE TABLE IF NOT EXISTS polls (
    poll_id  TEXT PRIMARY KEY,
    user_id  {BIGINT},
    chat_id  {BIGINT},
    word_id  TEXT,
    correct  INTEGER,
    left_n   INTEGER,
    created  {FLOAT}
);
CREATE TABLE IF NOT EXISTS gif_stock (
    kind     TEXT PRIMARY KEY,
    data     TEXT,
    fetched  {FLOAT}
);
CREATE TABLE IF NOT EXISTS badges (
    user_id    {BIGINT},
    badge_id   TEXT,
    level      INTEGER DEFAULT 1,
    earned_at  {FLOAT},
    PRIMARY KEY (user_id, badge_id)
);
CREATE TABLE IF NOT EXISTS counters (
    user_id  {BIGINT},
    key      TEXT,
    value    {BIGINT} DEFAULT 0,
    PRIMARY KEY (user_id, key)
);
CREATE TABLE IF NOT EXISTS paw_ledger (
    user_id  {BIGINT},
    ref      TEXT,
    delta    INTEGER,
    ts       {FLOAT},
    PRIMARY KEY (user_id, ref)
);
CREATE TABLE IF NOT EXISTS streak_saves (
    user_id  {BIGINT},
    day      TEXT,
    kind     TEXT,
    PRIMARY KEY (user_id, day)
);
CREATE TABLE IF NOT EXISTS kanji_cards (
    user_id   {BIGINT},
    kanji     TEXT,
    step      INTEGER DEFAULT 0,
    due       TEXT,
    learned   TEXT,
    last      TEXT,
    lapses    INTEGER DEFAULT 0,
    mastered  TEXT,
    locked    TEXT,
    PRIMARY KEY (user_id, kanji)
);
CREATE INDEX IF NOT EXISTS ix_kanji_due ON kanji_cards(user_id, due);
CREATE TABLE IF NOT EXISTS last_choices (
    user_id  {BIGINT},
    word_id  TEXT,
    mode     TEXT,
    data     TEXT,
    PRIMARY KEY (user_id, word_id, mode)
);
CREATE TABLE IF NOT EXISTS ai_cache (
    key   TEXT PRIMARY KEY,
    text  TEXT,
    at    {FLOAT}
);
CREATE TABLE IF NOT EXISTS anime_cache (
    key   TEXT PRIMARY KEY,
    data  TEXT,
    at    {FLOAT}
);
CREATE TABLE IF NOT EXISTS channel_log (
    id    {SERIAL},
    at    {FLOAT},
    kind  TEXT,
    ref   TEXT
);
CREATE TABLE IF NOT EXISTS visits (
    user_id  {BIGINT},
    day      TEXT,
    PRIMARY KEY (user_id, day)
);
CREATE TABLE IF NOT EXISTS taps (
    user_id  {BIGINT},
    ts       {FLOAT},
    day      TEXT,
    name     TEXT,
    detail   TEXT
);
CREATE INDEX IF NOT EXISTS ix_taps_day ON taps(day);
"""
TYPES = ({"BIGINT": "BIGINT", "FLOAT": "DOUBLE PRECISION", "SERIAL": "BIGSERIAL PRIMARY KEY"} if IS_PG else
         {"BIGINT": "INTEGER", "FLOAT": "REAL", "SERIAL": "INTEGER PRIMARY KEY AUTOINCREMENT"})

SETTINGS = {
    "level":         lambda v: v if v in vocab.LEVELS else None,
    "new_per_day":   lambda v: max(0, min(int(v), 100)),
    "word_time":     lambda v: _hhmm(v),
    "reminder_time": lambda v: _hhmm(v),
    "notify":        lambda v: 1 if v else 0,
    "tz":            lambda v: v if _valid_tz(v) else None,
    "public_name":   lambda v: (str(v).strip()[:24] or None) if v else None,
    "exam_date":     lambda v: date.fromisoformat(v).isoformat() if v else None,
    "lang":          lambda v: v if v in LANGS else None,
    "romaji":        lambda v: 1 if v else 0,
}
LANGS = ("en", "fa")


def lang_of(user: Optional[dict]) -> str:
    return (user or {}).get("lang") if (user or {}).get("lang") in LANGS else "en"


def _hhmm(v):
    h, m = str(v).split(":")
    return f"{int(h) % 24:02d}:{int(m) % 60:02d}"


def _valid_tz(v):
    try:
        ZoneInfo(v)
        return True
    except Exception:
        return False


class _Row(dict):
    """Row that works like sqlite3.Row: row["name"] and row[0] (even with duplicate column names)."""
    def __init__(self, names, values):
        super().__init__(zip(names, values))
        self._values = tuple(values)

    def __getitem__(self, k):
        return self._values[k] if isinstance(k, int) else super().__getitem__(k)

    def __iter__(self):                    # iterate values, like a tuple/sqlite3.Row
        return iter(self._values)

    def keys(self):
        return super().keys()


class _PG:
    """Tiny adapter so the same SQL (with ? placeholders) runs on Postgres."""
    def __init__(self, raw):
        self.raw = raw

    def execute(self, sql, params=()):
        cur = self.raw.cursor(row_factory=_row_factory)
        cur.execute(re.sub(r"\?", "%s", sql), tuple(params))
        return cur


def _row_factory(cursor):
    names = [d.name for d in cursor.description] if cursor.description else []
    return lambda values: _Row(names, values)


def region() -> Optional[str]:
    """Where the database is, e.g. "us-east-1" (the only part of its address that is not private)"""
    m = re.search(r"\.((?:[a-z]+-){2,3}\d)\.(?:aws|azure)\.neon\.tech", DATABASE_URL)
    return m[1] if m else None


_pool = None
CHECK_AFTER = 20             # seconds a connection may rest before it is tested again (a test is a trip to Neon)


def _used(raw):
    raw.used_at = time.time()


def _check(raw):
    if time.time() - getattr(raw, "used_at", 0) > CHECK_AFTER:
        _get_pool().check_connection(raw)


def _get_pool():
    global _pool
    if _pool is None:
        from psycopg_pool import ConnectionPool
        # prepare_threshold=None: required for Neon's pooled (pgbouncer) connection string
        _pool = ConnectionPool(DATABASE_URL, min_size=0, max_size=4, open=True,
                               kwargs={"prepare_threshold": None, "autocommit": False},
                               check=_check, configure=_used, reset=_used)
        import atexit
        atexit.register(lambda: _pool.close(timeout=1))
    return _pool


# One connection and one transaction per API request (see request_scope), opened on first use.
# Each trip to Neon crosses the network, so a request that used to open 5-7 transactions
# (each with its own pool check, BEGIN and COMMIT) now pays for that once.
_req = ContextVar("userdb_request", default=None)


class _Rows:
    """The rows of a SELECT, read like a cursor."""
    def __init__(self, rows):
        self._rows, self._at = rows, 0

    def fetchone(self):
        row = self._rows[self._at] if self._at < len(self._rows) else None
        self._at += 1
        return row

    def fetchall(self):
        rows, self._at = self._rows[self._at:], len(self._rows)
        return rows

    def __iter__(self):
        return iter(self.fetchall())


_WRITES = re.compile(r"\s*(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+(\w+)", re.I)


class _Remembers:
    """A request's connection. The same SELECT asked twice in one request goes to the database once, until
    something is written to a table it reads. The screens ask for the same few things (the user, the
    counters, the study days) from many places, and every question is a trip to Neon."""
    def __init__(self, raw):
        self._raw, self._seen = raw, {}

    def execute(self, sql, params=()):
        params = tuple(params)
        if sql.lstrip()[:6].upper() == "SELECT":
            key = (sql, params)
            if key not in self._seen:
                self._seen[key] = self._raw.execute(sql, params).fetchall()
            return _Rows(self._seen[key])
        table = _WRITES.match(sql)
        if table:
            word = re.compile(rf"\b{table[1]}\b", re.I)
            self._seen = {k: v for k, v in self._seen.items() if not word.search(k[0])}
        else:
            self._seen = {}
        return self._raw.execute(sql, params)

    def fetch_ahead(self, reads):
        """Ask many SELECTs in one trip (Postgres), so they are remembered when the code asks them.
        Each result comes back as JSON, so every column of a read needs a name of its own."""
        reads = [(sql, tuple(p)) for sql, p in dict.fromkeys((q, tuple(p)) for q, p in reads) if (sql, tuple(p)) not in self._seen]
        if not reads:
            return
        both = "SELECT " + ", ".join(f"(SELECT json_agg(ahead) FROM ({sql}) ahead)" for sql, _ in reads)
        for key, rows in zip(reads, self._raw.execute(both, [x for _, p in reads for x in p]).fetchone()):
            self._seen[key] = [_Row(row.keys(), row.values()) for row in rows or []]


def fetch_ahead(reads):
    """[(sql, params)] a request is about to ask, fetched together. SQLite has no trips to save, and outside
    a request nothing is remembered: both skip it."""
    scope = _req.get()
    if IS_PG and scope is not None:
        scope.get().fetch_ahead(reads)


class _Scope:
    def __init__(self):
        self.c = None          # the open connection, once something needs it
        self._raw = None
        self._close = None

    def get(self):
        if self.c is None:
            _ready()
            if IS_PG:
                cm = _get_pool().connection()
                self._raw, self._close = _PG(cm.__enter__()), cm.__exit__
            else:
                self._raw = _sqlite()
                self._raw.execute("BEGIN IMMEDIATE")   # requests take turns instead of tripping over each other
                self._close = None
            self.c = _Remembers(self._raw)
        return self.c

    def end(self, ok: bool):
        if self.c is None:
            return
        if IS_PG:
            exc = (None, None, None) if ok else (RuntimeError, RuntimeError("request failed"), None)
            self._close(*exc)                   # the pool commits on success, rolls back on error
        else:
            try:
                self._raw.commit() if ok else self._raw.rollback()
            finally:
                self._raw.close()
        self.c = self._raw = None


@contextmanager
def request_scope():
    """Wrap one API request: every conn() inside shares a single transaction."""
    scope = _Scope()
    token = _req.set(scope)
    ok = False
    try:
        yield scope
        ok = True
    finally:
        _req.reset(token)
        scope.end(ok)


def commit_now():
    """Inside a request: commit what we have and give the connection back now (before a slow call
    to another service). Anything after this opens a new transaction."""
    scope = _req.get()
    if scope is not None:
        scope.end(True)


def _sqlite():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    # a request's work runs on a worker thread, its start and end on the event loop's: share it,
    # one step at a time (never two threads at once)
    c = sqlite3.connect(DB_PATH, timeout=10, check_same_thread=False)
    c.row_factory = sqlite3.Row
    return c


@contextmanager
def conn():
    scope = _req.get()
    if scope is not None:                       # inside a request: share its transaction
        yield scope.get()
        return
    _ready()
    if IS_PG:
        with _get_pool().connection() as raw:   # commits on success, rolls back on error
            yield _PG(raw)
        return
    c = _sqlite()
    try:
        yield c
        c.commit()
    finally:
        c.close()


class _Start(threading.Thread):
    """Connects to Neon and asks whether the tables are set up, while the rest of the app is still loading:
    a sleeping server and a sleeping database wake side by side, not one after the other."""
    def __init__(self):
        super().__init__(daemon=True)
        self.ok = False
        self.lock = threading.RLock()
        self.setting_up = False

    def run(self):
        self.ok = _is_set_up()
        boot.mark("database")


_start = None                # until the tables are known to be there


def _ready():
    """Before the first use of the database: wait for _Start, and set the tables up if they are not"""
    global _start
    start = _start
    if start is None or threading.current_thread() is start:
        return
    with start.lock:
        if _start is None or start.setting_up:           # done meanwhile, or init() itself is asking
            return
        start.join()
        if not start.ok:
            start.setting_up = True
            own = _req.set(None)                          # not inside the transaction of the request that waits
            try:
                init()
            finally:
                _req.reset(own)
                start.setting_up = False
        _start = None


def _version() -> str:
    """Changes with this file, which holds the tables and everything that moves old data"""
    with open(os.path.abspath(__file__), "rb") as f:
        return "schema:" + hashlib.sha1(f.read()).hexdigest()[:12]


def _is_set_up() -> bool:
    """Did this version of the app already prepare this database? Then a cold start asks one question
    instead of sending init()'s sixty statements, each a trip to Neon."""
    try:
        with conn() as c:
            return c.execute("SELECT 1 FROM counters WHERE user_id=-1 AND key=?", (_version(),)).fetchone() is not None
    except Exception:                       # a new, empty database
        return False


def init():
    ddl = SCHEMA.format(**TYPES)
    with _lock, conn() as c:
        if not IS_PG:
            c.execute("PRAGMA journal_mode=WAL")
        for stmt in [x.strip() for x in ddl.split(";") if x.strip()]:
            c.execute(stmt)
        # columns added after the first release (CREATE TABLE IF NOT EXISTS skips old tables)
        added = {"users": (("lang", "TEXT DEFAULT 'en'"), ("blocked_at", TYPES["FLOAT"]),
                 ("unlocked", "TEXT DEFAULT ''"), ("romaji", "INTEGER DEFAULT 0"),
                 ("hearts", "INTEGER"), ("hearts_at", TYPES["FLOAT"]), ("hearts_day", "TEXT"),
                 ("member_at", TYPES["FLOAT"])),
                 "cards": (("kind", "TEXT DEFAULT 'word'"), ("mastered", "TEXT"), ("locked", "TEXT"),
                           ("stability", TYPES["FLOAT"]), ("difficulty", TYPES["FLOAT"]))}
        for table, cols in added.items():
            have = [] if IS_PG else [r[1] for r in c.execute(f"PRAGMA table_info({table})")]
            for col, typ in cols:
                if IS_PG:
                    c.execute(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {col} {typ}")
                elif col not in have:
                    c.execute(f"ALTER TABLE {table} ADD COLUMN {col} {typ}")
        # Dec 2026: quizzes pay paw points and every price went ×4, so older balances go ×4 too (once)
        if c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, 'migrate:paw_x4', 1) "
                     "ON CONFLICT(user_id, key) DO NOTHING RETURNING key").fetchone():
            c.execute("INSERT INTO paw_ledger(user_id, ref, delta, ts) SELECT user_id, 'rescale:x4', 3 * SUM(delta), ? "
                      "FROM paw_ledger WHERE 1=1 GROUP BY user_id HAVING SUM(delta) > 0 "
                      "ON CONFLICT(user_id, ref) DO NOTHING", (time.time(),))
        # Dec 2026: the Persian meanings became Iranian Persian (no Dari alternatives). Quizzes in
        # progress and the remembered wrong options still hold the old text: rewrite them (once).
        if c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, 'migrate:fa_iran', 1) "
                     "ON CONFLICT(user_id, key) DO NOTHING RETURNING key").fetchone():
            _migrate_fa_iran(c)
        # Dec 2026: one review deck. Kanji cards move into `cards`; every start picks up any that are
        # still missing (an older server may write one while a new version goes live). kanji_cards
        # itself stays as it was, as a backup.
        _kanji_into_cards(c)
        if c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, 'migrate:one_deck', 1) "
                     "ON CONFLICT(user_id, key) DO NOTHING RETURNING key").fetchone():
            _it_words_into_cards(c)
            _kana_into_cards(c)
        c.execute("DELETE FROM counters WHERE user_id=-1 AND key LIKE ?", ("schema:%",))
        c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, ?, 1) ON CONFLICT(user_id, key) DO NOTHING", (_version(),))


def _kanji_into_cards(c):
    """The old kanji ladder (1, 3, 7, 21, 60, 120 days by step) as cards: same due day, same wait"""
    noon = ("EXTRACT(EPOCH FROM k.last::date) + 43200" if IS_PG else "strftime('%s', k.last) + 43200")
    c.execute(f"""INSERT INTO cards(user_id, word_id, kind, reps, ivl, ease, due, lapses, added, last_review, mastered, locked)
                  SELECT k.user_id, 'K:' || k.kanji, 'kanji', k.step + 1,
                         CASE k.step WHEN 0 THEN 1 WHEN 1 THEN 3 WHEN 2 THEN 7 WHEN 3 THEN 21 WHEN 4 THEN 60 ELSE 120 END,
                         2.5, k.due, k.lapses, k.learned, CASE WHEN k.last IS NULL THEN NULL ELSE {noon} END, k.mastered, k.locked
                  FROM kanji_cards k
                  WHERE NOT EXISTS (SELECT 1 FROM cards x WHERE x.user_id = k.user_id AND x.word_id = 'K:' || k.kanji)
                  ON CONFLICT(user_id, word_id) DO NOTHING""")


def _it_words_into_cards(c):
    """IT words were kept as copies among the learner's own words (U12); they get their own id (IT-V-…)"""
    for r in c.execute("SELECT user_id, key, value FROM counters WHERE substr(key, 1, 7) = 'itword:'").fetchall():
        uid, new, old = r[0], r[1][7:], f"U{r[2]}"
        c.execute("UPDATE cards SET word_id=?, kind='it' WHERE user_id=? AND word_id=?", (new, uid, old))
        c.execute("UPDATE reviews SET word_id=?, kind=CASE WHEN kind='srs' THEN 'srs:it' ELSE kind END "
                  "WHERE user_id=? AND word_id=?", (new, uid, old))
        c.execute("DELETE FROM my_words WHERE user_id=? AND id=?", (uid, r[2]))


KANA_SPREAD = 21            # days over which letters learned before the deck come back


def _kana_into_cards(c):
    """Letters from finished kana lessons become cards. Missed ones come back tomorrow, the rest a
    few a day over three weeks, so nobody opens the app to 200 letters at once. People who said they can
    already read kana, and lessons skipped by passing the final test, get none."""
    with open(os.path.join(_BASE, "data", "kana.json"), encoding="utf-8") as f:
        lessons = json.load(f)["lessons"]
    rows = {}
    for r in c.execute("SELECT user_id, key, value FROM counters WHERE substr(key, 1, 5) = 'kana:'").fetchall():
        rows.setdefault(r[0], {})[r[1]] = r[2]
    users = {r["user_id"]: dict(r) for r in c.execute("SELECT * FROM users").fetchall()} if rows else {}
    cards = []
    for uid, have in rows.items():
        if have.get("kana:choice") == 2:
            continue
        day = today(users.get(uid) or {})
        known = [it["k"] for L in lessons if have.get(f"kana:l:{L['id']}", 0) >= 50 for it in L["items"]]
        for i, k in enumerate(known):
            weak = have.get(f"kana:m:{k}", 0) > 0
            due = day + timedelta(days=1 if weak else 1 + i % KANA_SPREAD)
            cards.append((uid, items.kana_id(k), "kana", 1 if weak else 3, 1 if weak else 10, 2.5, due.isoformat(), 0, day.isoformat()))
    for i in range(0, len(cards), 100):
        part = cards[i:i + 100]
        c.execute("INSERT INTO cards(user_id, word_id, kind, reps, ivl, ease, due, lapses, added) VALUES "
                  + ",".join(["(?,?,?,?,?,?,?,?,?)"] * len(part)) + " ON CONFLICT(user_id, word_id) DO NOTHING",
                  [v for card in part for v in card])


def _migrate_fa_iran(c):
    """Swap old Persian strings for the new ones in quiz_sessions and last_choices (stored JSON)."""
    with open(os.path.join(_BASE, "data", "fa_iran_map.json"), encoding="utf-8") as f:
        swap = json.load(f)                                # old → new, longest first

    def fix(text):
        for old, new in swap.items():
            if old in text:
                text = text.replace(old, new)
        return text
    for table, keys in (("quiz_sessions", ("user_id",)), ("last_choices", ("user_id", "word_id", "mode"))):
        cols = ", ".join(keys)
        for row in c.execute(f"SELECT {cols}, data FROM {table}").fetchall():
            vals = [row[i] for i in range(len(keys) + 1)]
            data = vals[-1] or ""
            new = fix(data)
            if new != data:
                where = " AND ".join(f"{k}=?" for k in keys)
                c.execute(f"UPDATE {table} SET data=? WHERE {where}", (new, *vals[:-1]))


# ── Users ──────────────────────────────────────────────────────────────────────
def ensure_user(user_id: int, first_name: str = None, username: str = None,
                chat_id: int = None, language_code: str = None) -> dict:
    with _lock, conn() as c:
        row = c.execute(USER, (user_id,)).fetchone()
        if not row:
            # ON CONFLICT: a brand-new user's first requests can arrive together (the bot and the app,
            # or two app calls on different servers); the second one just finds the row already there
            # a Persian Telegram starts in Persian (they can switch in Settings or with /language)
            first_lang = "fa" if (language_code or "").lower().startswith("fa") else "en"
            c.execute("INSERT INTO users(user_id, first_name, username, created_at, chat_id, level, lang) "
                      "VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id) DO NOTHING",
                      (user_id, first_name, username, time.time(), chat_id, LADDER[0], first_lang))
        else:
            sets, args = [], []
            for k, v in (("first_name", first_name), ("username", username), ("chat_id", chat_id)):
                if v is not None and row[k] != v:
                    sets.append(f"{k}=?"); args.append(v)
            if row["blocked_at"]:                     # they're back: no longer blocked
                sets.append("blocked_at=NULL")
            if sets:
                c.execute(f"UPDATE users SET {', '.join(sets)} WHERE user_id=?", (*args, user_id))
        return dict(c.execute(USER, (user_id,)).fetchone())


def get_user(user_id: int) -> Optional[dict]:
    with conn() as c:
        row = c.execute(USER, (user_id,)).fetchone()
        return dict(row) if row else None


def update_settings(user_id: int, **values) -> dict:
    clean = {}
    for k, v in values.items():
        if k in SETTINGS:
            try:
                clean[k] = SETTINGS[k](v)
            except Exception:
                raise ValueError(f"Invalid value for {k}")
            if clean[k] is None and k in ("level", "tz", "lang"):
                raise ValueError(f"Invalid value for {k}")
    if clean.get("level") and clean["level"] not in levels(user_id)["unlocked"]:
        raise ValueError("locked")
    if clean:
        with _lock, conn() as c:
            c.execute(f"UPDATE users SET {', '.join(f'{k}=?' for k in clean)} WHERE user_id=?",
                      (*clean.values(), user_id))
    return get_user(user_id)


def mark_sent(user_id: int, field: str, day: str):
    assert field in ("last_word_day", "last_remind_day")
    with _lock, conn() as c:
        c.execute(f"UPDATE users SET {field}=? WHERE user_id=?", (day, user_id))


def all_users() -> list[dict]:
    with conn() as c:
        return [dict(r) for r in c.execute("SELECT * FROM users")]


def today(user: dict) -> date:
    return datetime.now(ZoneInfo(user.get("tz") or DEFAULT_TZ)).date()


def set_blocked(user_id: int, blocked: bool = True):
    """Telegram refused a message: the user blocked the bot (or deleted their account)."""
    with conn() as c:
        c.execute("UPDATE users SET blocked_at=? WHERE user_id=?", (time.time() if blocked else None, user_id))


def display_name(u: dict) -> str:
    name = u.get("first_name") or "?"
    return f"{name} (@{u['username']})" if u.get("username") else name


def app_numbers() -> dict:
    """For the admin's /admin command: how many people use the app (days in Tokyo time)."""
    tz = ZoneInfo(DEFAULT_TZ)
    now = datetime.now(tz)
    day = now.date()
    midnight = datetime(day.year, day.month, day.day, tzinfo=tz).timestamp()
    week = (day - timedelta(days=6)).isoformat()
    with conn() as c:
        one = lambda sql, *a: (c.execute(sql, a).fetchone() or [0])[0] or 0
        out = {
            "users": one("SELECT count(*) FROM users"),
            "new_today": one("SELECT count(*) FROM users WHERE created_at >= ?", midnight),
            "new_week": one("SELECT count(*) FROM users WHERE created_at >= ?", midnight - 6 * 86400),
            "studied": one("SELECT count(DISTINCT user_id) FROM activity"),
            "active_today": one("SELECT count(DISTINCT user_id) FROM activity WHERE day = ?", day.isoformat()),
            "active_week": one("SELECT count(DISTINCT user_id) FROM activity WHERE day >= ?", week),
            "answers": one("SELECT coalesce(sum(reviews), 0) FROM activity"),
            "blocked": one("SELECT count(*) FROM users WHERE blocked_at IS NOT NULL"),
        }
        out["latest"] = [dict(r) for r in c.execute(
            "SELECT first_name, username, created_at FROM users ORDER BY created_at DESC LIMIT 5")]
    return out


def now_hhmm(user: dict) -> str:
    return datetime.now(ZoneInfo(user.get("tz") or DEFAULT_TZ)).strftime("%H:%M")

# ── What every screen reads (the SQL is shared so that one request asks it once) ──
USER = "SELECT * FROM users WHERE user_id=?"
COUNTERS = "SELECT key, value FROM counters WHERE user_id=?"
BADGES = "SELECT badge_id, level, earned_at FROM badges WHERE user_id=?"
STUDY_DAYS = "SELECT day FROM activity WHERE user_id=? AND reviews>0 ORDER BY day"
SAVED_DAYS = "SELECT day FROM streak_saves WHERE user_id=?"
CARD_IDS = "SELECT word_id FROM cards WHERE user_id=?"
DAY = "SELECT reviews, new_words FROM activity WHERE user_id=? AND day=?"
# words waiting as cards but never studied (missed in a quiz, added by hand)
WAITING_NEW = ("SELECT COUNT(*) FROM cards WHERE user_id=? AND kind='word' AND due<=? AND reps=0 "
               "AND lapses=0 AND last_review IS NULL")


def basics(user_id: int) -> list:
    """What nearly every request looks at, to fetch in one trip (fetch_ahead)"""
    return [(q, (user_id,)) for q in (USER, COUNTERS, BADGES, STUDY_DAYS, SAVED_DAYS)]


def counters(c, user_id: int) -> dict:
    """All of a user's counters: a screen looks at a dozen of them"""
    return {r[0]: r[1] for r in c.execute(COUNTERS, (user_id,))}


# ── Personal words ─────────────────────────────────────────────────────────────
def _custom_word(row) -> dict:
    return {
        "id": f"U{row['id']}", "level": "MY", "kanji": row["word"],
        "reading": row["reading"] or "", "romaji": "", "english": row["meaning"], "persian": "",
        "hint": "", "pos": "", "pos_list": [], "topic_no": None, "topic_ja": "",
        "topic_en": "My words", "topic_fa": "واژه‌های من", "example_jp": "", "example_en": "", "example_target": "",
        "also_in": [], "has_kanji": bool(vocab._KANJI_RE.search(row["word"])),
        "custom": True,
        "verb_group": None, "transitivity": "", "suru_verb": False,
    }


def my_words(user_id: int) -> list[dict]:
    with conn() as c:
        rows = c.execute("SELECT * FROM my_words WHERE user_id=? ORDER BY id", (user_id,)).fetchall()
    return [_custom_word(r) for r in rows]


def add_my_word(user_id: int, word: str, reading: str, meaning: str) -> dict:
    word, meaning = (word or "").strip(), (meaning or "").strip()
    if not word or not meaning:
        raise ValueError("Word and meaning are required.")
    with _lock, conn() as c:
        row = c.execute("INSERT INTO my_words(user_id, word, reading, meaning, created_at) "
                        "VALUES (?,?,?,?,?) RETURNING *", (user_id, word[:40], (reading or "").strip()[:40],
                                                           meaning[:120], time.time())).fetchone()
    w = _custom_word(row)
    add_card(user_id, w["id"])          # new personal words go straight into reviews
    return w


def delete_my_word(user_id: int, word_id: str) -> bool:
    if not (word_id.startswith("U") and word_id[1:].isdigit()):
        return False
    with _lock, conn() as c:
        n = c.execute("DELETE FROM my_words WHERE id=? AND user_id=?",
                      (int(word_id[1:]), user_id)).rowcount
        c.execute("DELETE FROM cards WHERE user_id=? AND word_id=?", (user_id, word_id))
    return n > 0


def get_word(user_id: int, word_id: str) -> Optional[dict]:
    if word_id in vocab.BY_ID:
        return vocab.BY_ID[word_id]
    if word_id.startswith("U") and word_id[1:].isdigit():
        with conn() as c:
            row = c.execute("SELECT * FROM my_words WHERE id=? AND user_id=?",
                            (int(word_id[1:]), user_id)).fetchone()
        return _custom_word(row) if row else None
    if items.kind_of(word_id) == "it":
        import it_japanese                       # it needs userdb itself
        return it_japanese.word(word_id) if it_japanese.allowed(user_id) else None
    return None

# ── Spaced repetition (FSRS, see memory.py; grades 0 Again · 1 Hard · 2 Good · 3 Easy) ─
# `ease` belongs to the schedule before FSRS: no longer changed, read only to convert a card.
def _card_dict(row) -> dict:
    d = dict(row)
    d["interval"] = d.pop("ivl")
    return d


def _card(c, user_id, word_id):
    row = c.execute("SELECT * FROM cards WHERE user_id=? AND word_id=?", (user_id, word_id)).fetchone()
    return _card_dict(row) if row else None


def add_card(user_id: int, word_id: str, days: int = 0) -> bool:
    """Put a word into the review queue, due today (or in `days` days). False if already there."""
    user = get_user(user_id) or ensure_user(user_id)
    with _lock, conn() as c:
        if _card(c, user_id, word_id):
            return False
        c.execute("INSERT INTO cards(user_id, word_id, kind, due) VALUES (?,?,?,?)",
                  (user_id, word_id, items.kind_of(word_id), (today(user) + timedelta(days=max(0, days))).isoformat()))
    return True


def _memory(card: dict) -> Optional[tuple]:
    """(stability, difficulty) of a card. One last graded before FSRS (Dec 2026) has only its wait and ease yet:
    they are converted here, and written as FSRS with its next grade."""
    if card.get("stability") is not None:
        return card["stability"], card["difficulty"]
    return None if never_graded(card) else memory.from_sm2(card["interval"], card["ease"])


def schedule(card: Optional[dict], grade: int, days: Optional[float] = None) -> dict:
    """Return the new card state after a grade. Pure function (easy to test).
    days: since the card was last seen (days_since); left out, as if reviewed right on its day."""
    c = dict(card or {"reps": 0, "interval": 0.0, "ease": 2.5, "lapses": 0, "last_review": None})
    s, d = memory.review(_memory(c), grade, c["interval"] if days is None else days)
    c["stability"], c["difficulty"] = round(s, 4), round(d, 4)
    if grade == 0:
        c["lapses"] += 1 if c["reps"] > 0 else 0
        c["interval"] = 0.0
        c["reps"] = 0
        return c
    c["interval"] = float(memory.interval(s))
    c["reps"] += 1
    return c


def days_since(card: Optional[dict], user: dict, day: date) -> Optional[int]:
    """Days since the card was last reviewed, or learned in a lesson. None: not known"""
    if not card:
        return None
    if card.get("last_review"):
        last = datetime.fromtimestamp(card["last_review"], ZoneInfo(user.get("tz") or DEFAULT_TZ)).date()
    elif card.get("added"):
        last = date.fromisoformat(card["added"])
    else:
        return None
    return max(0, (day - last).days)


def waits(card: Optional[dict], days: Optional[float]) -> list:
    """The days until the card comes back after Again (0: today), Hard, Good and Easy: what the buttons say"""
    return [round(schedule(card, g, days)["interval"]) for g in range(4)]


def never_graded(card: Optional[dict]) -> bool:
    return card is None or (card["reps"] == 0 and card["lapses"] == 0 and not card["last_review"])


def save_card(c, user_id: int, item_id: str, card: dict, due: date, day: date, reviewed: bool = True):
    """Write a card's new state (from schedule()); a card seen for the first time is added"""
    c.execute("""INSERT INTO cards(user_id, word_id, kind, reps, ivl, ease, due, lapses, added, last_review, mastered, locked,
                                   stability, difficulty)
                 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                 ON CONFLICT(user_id, word_id) DO UPDATE SET
                   reps=excluded.reps, ivl=excluded.ivl, ease=excluded.ease, due=excluded.due, lapses=excluded.lapses,
                   last_review=COALESCE(excluded.last_review, cards.last_review),
                   mastered=excluded.mastered, locked=excluded.locked,
                   stability=excluded.stability, difficulty=excluded.difficulty,
                   added=COALESCE(cards.added, excluded.added)""",
              (user_id, item_id, items.kind_of(item_id), card["reps"], card["interval"], card["ease"], due.isoformat(),
               card["lapses"], day.isoformat(), time.time() if reviewed else None, card.get("mastered"), card.get("locked"),
               card.get("stability"), card.get("difficulty")))


def grade(user_id: int, word_id: str, g: int, marks: Optional[dict] = None) -> dict:
    """Grade any item (see items.py). marks: {"mastered": day, "locked": day} for kanji."""
    if g not in (0, 1, 2, 3):
        raise ValueError("grade must be 0–3")
    user = get_user(user_id) or ensure_user(user_id)
    day = today(user)
    kind = items.kind_of(word_id)
    with _lock, conn() as c:
        old = _card(c, user_id, word_id)
        is_new = kind in items.VOCAB_KINDS and never_graded(old)       # counts toward the day's new words
        new = {**schedule(old, g, days_since(old, user, day)), **(marks or {})}
        due = day + timedelta(days=round(new["interval"]))
        save_card(c, user_id, word_id, new, due, day)
        _log(c, user_id, word_id, day, "srs" if kind == "word" else f"srs:{kind}", g, int(g > 0), is_new)
    return {"word_id": word_id, "interval": new["interval"], "due": due.isoformat(),
            "again": g == 0, "is_new": is_new, "next": waits(new, 0), "_old": old}


def _log(c, user_id, word_id, day, kind, grade_, correct, is_new=False):
    c.execute("INSERT INTO reviews(user_id, word_id, ts, day, kind, grade, correct) VALUES (?,?,?,?,?,?,?)",
              (user_id, word_id, time.time(), day.isoformat(), kind, grade_, correct))
    c.execute("""INSERT INTO activity(user_id, day, reviews, correct, new_words) VALUES (?,?,1,?,?)
                 ON CONFLICT(user_id, day) DO UPDATE SET reviews=activity.reviews+1,
                 correct=activity.correct+excluded.correct, new_words=activity.new_words+excluded.new_words""",
              (user_id, day.isoformat(), correct, int(is_new)))


def record_quiz(user_id: int, word_id: str, correct: bool, kind: str = "quiz"):
    user = get_user(user_id) or ensure_user(user_id)
    with _lock, conn() as c:
        _log(c, user_id, word_id, today(user), kind, None, int(correct))


MISS_KEEPS = 0.4             # of the card's interval and stability: it was known once, so a quiz miss is not a new start


def comes_back(user_id: int, item_id: str, add: bool = True) -> bool:
    """A wrong quiz answer: the item is in the review deck by tomorrow. True if it will be.
    A card due later moves to tomorrow with a shorter interval (once: a second miss the same day changes
    nothing). A word with no card yet gets one, up to the day's number of new words, so one hard quiz
    can't bury the next day. add=False: only move a card that is there."""
    user = get_user(user_id) or ensure_user(user_id)
    day = today(user)
    tomorrow = (day + timedelta(days=1)).isoformat()
    with _lock, conn() as c:
        card = _card(c, user_id, item_id)
        if card:
            if (card["due"] or "") > tomorrow:
                s, d = _memory(card) or (None, None)
                c.execute("UPDATE cards SET due=?, ivl=?, stability=?, difficulty=? WHERE user_id=? AND word_id=?",
                          (tomorrow, round(max(1.0, card["interval"] * MISS_KEEPS), 2), s and s * MISS_KEEPS, d,
                           user_id, item_id))
            return True
        if not add:
            return False
        key = f"missed_new:{day.isoformat()}"
        row = c.execute("SELECT value FROM counters WHERE user_id=? AND key=?", (user_id, key)).fetchone()
        if (row[0] if row else 0) >= (user["new_per_day"] or 0):
            return False
        c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,1)
                     ON CONFLICT(user_id, key) DO UPDATE SET value=counters.value+1""", (user_id, key))
    return add_card(user_id, item_id, days=1)


def latest_wrong(user_id: int, ids: list) -> set:
    """Those of these items whose latest answer was wrong"""
    with conn() as c:
        return {i for i, ok in _latest(c, user_id, ids).items() if not ok}


def new_words(user_id: int, user: dict, per_day: int) -> list[dict]:
    """The new words still to learn today, at the user's level. per_day: today's pace (deck.new_pace)"""
    day = today(user).isoformat()
    with conn() as c:
        row = c.execute(DAY, (user_id, day)).fetchone()
        waiting = c.execute(WAITING_NEW, (user_id, day)).fetchone()[0]          # they are new words too
        left = max(0, per_day - ((row["new_words"] if row else 0) or 0) - waiting)
        if not left:
            return []
        known = {r[0] for r in c.execute(CARD_IDS, (user_id,))}
    return [w for w in vocab.filter_words(user["level"]) if w["id"] not in known][:left]


# reviews rows about words (kanji and kana answers are in the same log)
WORD_ANSWERS = "kind NOT IN ('srs:kanji', 'srs:kana', 'srs:grammar', 'quiz:grammar', 'quiz:grammar_meaning')"
WORD_CARDS = "kind IN ('word', 'it')"


# ── Stats ──────────────────────────────────────────────────────────────────────
def study_days(c, user_id: int) -> tuple[list, set]:
    """Days with study, and days kept by a Nap Day or a streak rescue."""
    days = [date.fromisoformat(r[0]) for r in c.execute(STUDY_DAYS, (user_id,))]
    saved = {date.fromisoformat(r[0]) for r in c.execute(SAVED_DAYS, (user_id,))}
    return days, saved


def streak(user_id: int, user: dict = None) -> dict:
    user = user or get_user(user_id) or ensure_user(user_id)
    with conn() as c:
        days, saved = study_days(c, user_id)
    return _streak_from(days, user, saved)


def _streak_from(days: list, user: dict, saved=()) -> dict:
    """Current and best run of study days, from a sorted list of dates.
    Saved days (Nap Day, rescue) keep the run going as if studied."""
    studied = set(days)
    s = studied | set(saved)
    t = today(user)
    cur, d = 0, t if t in s else t - timedelta(days=1)
    while d in s:
        cur += 1
        d -= timedelta(days=1)
    best = run = 0
    prev = None
    for d in sorted(s):
        run = run + 1 if prev and d - prev == timedelta(days=1) else 1
        best, prev = max(best, run), d
    return {"current": cur, "best": max(best, cur), "studied_today": t in studied}


def _stats_reads(user_id: int, t: date) -> list:
    return [("SELECT word_id, ivl, reps FROM cards WHERE user_id=?", (user_id,)),
            ("SELECT day, reviews, correct FROM activity WHERE user_id=? AND day>=? ORDER BY day",
             (user_id, (t - timedelta(days=364)).isoformat())),
            ("SELECT COALESCE(SUM(reviews),0) AS n, COALESCE(SUM(correct),0) AS ok FROM activity WHERE user_id=?", (user_id,)),
            ("""SELECT word_id, COUNT(*) n FROM reviews WHERE user_id=? AND correct=0
                GROUP BY word_id ORDER BY n DESC, MAX(ts) DESC""", (user_id,))]


def _week_reads(user_id: int, since: str) -> list:
    return [("SELECT COUNT(*) AS days, COALESCE(SUM(reviews),0) AS n, COALESCE(SUM(correct),0) AS ok, COALESCE(SUM(new_words),0) AS new "
             "FROM activity WHERE user_id=? AND day>=? AND reviews>0", (user_id, since)),
            ("SELECT word_id, COUNT(*) n FROM reviews WHERE user_id=? AND day>=? AND correct=0 "
             "GROUP BY word_id ORDER BY n DESC, MAX(ts) DESC", (user_id, since))]


def _week_start(user: dict) -> str:
    return (today(user) - timedelta(days=6)).isoformat()


def stats_reads(user_id: int, user: dict) -> list:
    """What stats() and week() ask the database, to fetch in one trip (fetch_ahead)"""
    return [*_stats_reads(user_id, today(user)), *_week_reads(user_id, _week_start(user)),
            (LATEST_ANSWERS, (user_id,)), (CARD_IDS, (user_id,))]


def stats(user_id: int) -> dict:
    user = get_user(user_id) or ensure_user(user_id)
    t = today(user)
    cards_read, days_read, sums_read, missed_read = _stats_reads(user_id, t)
    with conn() as c:
        cards = [dict(r) for r in c.execute(*cards_read)]
        act = [dict(r) for r in c.execute(*days_read)]
        tot = c.execute(*sums_read).fetchone()
        missed = c.execute(*missed_read).fetchall()
        states = word_states(c, user_id)
    # known / learning: the app's one rule (word_states); mastered: a card three weeks or more away
    per = {lv: {"level": lv, "total": len(vocab.filter_words(lv)), "known": 0, "learning": 0, "mastered": 0}
           for lv in vocab.LEVELS}
    for wid, st in states.items():
        w = vocab.BY_ID.get(wid)
        if w and w["level"] in per:
            per[w["level"]][st] += 1
    for cd in cards:
        w = vocab.BY_ID.get(cd["word_id"])
        if w and w["level"] in per and cd["ivl"] >= MASTERED_DAYS:
            per[w["level"]]["mastered"] += 1
    exam = user.get("exam_date")
    return {
        "streak": streak(user_id, user),
        "total_reviews": tot[0], "total_correct": tot[1],
        "accuracy": round(tot[1] / tot[0] * 100) if tot[0] else 0,
        "levels": list(per.values()),
        "heatmap": act,
        "exam_date": exam,
        "exam_days_left": (date.fromisoformat(exam) - t).days if exam else None,
        "most_missed": [
            {**{k: w.get(k, "") for k in ("id", "kanji", "reading", "english", "persian", "level")}, "count": m["n"]}
            for m in missed if (w := get_word(user_id, m["word_id"]))      # words only: kanji have their own page
        ][:10],
        "today": t.isoformat(),
    }


def week(user_id: int) -> dict:
    """The Me tab's recap: the last 7 days with today. Days studied, new words, answers and how many were
    right, and the two or three things missed most (words and grammar points, with their ids to open)."""
    import grammar                                   # here: grammar imports this module
    user = get_user(user_id) or ensure_user(user_id)
    sums_read, missed_read = _week_reads(user_id, _week_start(user))
    with conn() as c:
        n, answers, right, new = c.execute(*sums_read).fetchone()
        missed = c.execute(*missed_read).fetchall()
    hard = []
    for r in missed:
        kind = items.kind_of(r["word_id"])
        if kind == "grammar" and (p := grammar.BY_ID.get(r["word_id"])):
            hard.append({"id": p["id"], "kind": "grammar", "kanji": p["pattern"]})
        elif kind in items.VOCAB_KINDS and (w := get_word(user_id, r["word_id"])):
            hard.append({"id": w["id"], "kind": "word", "kanji": w["kanji"]})
        if len(hard) == 3:
            break
    return {"days": int(n), "answers": int(answers), "pct": round(100 * right / answers) if answers else None,
            "new_words": int(new), "hard": hard}


def leaderboard(user_id: int, limit: int = 20) -> dict:
    since = (date.today() - timedelta(days=6)).isoformat()
    with conn() as c:
        rows = c.execute("""SELECT u.user_id, u.public_name, COALESCE(SUM(a.reviews),0) AS wk
                            FROM users u LEFT JOIN activity a ON a.user_id=u.user_id AND a.day>=?
                            WHERE u.public_name IS NOT NULL OR u.user_id=?
                            GROUP BY u.user_id, u.public_name ORDER BY wk DESC""", (since, user_id)).fetchall()
    # only the people shown need a streak: the top `limit` public names, and you
    shown, n_public = [], 0
    for r in rows:
        public = r["public_name"] is not None
        if (public and n_public < limit) or r["user_id"] == user_id:
            shown.append((n_public + 1, r))          # a place among the public names, so someone hidden leaves no gap
        n_public += public
    # their study days and time zones in two queries, not two per person
    ids = [r["user_id"] for _, r in shown]
    days, users = {u: [] for u in ids}, {}
    if ids:
        marks = ",".join("?" * len(ids))
        with conn() as c:
            for r in c.execute(f"SELECT user_id, day FROM activity WHERE reviews>0 AND user_id IN ({marks}) ORDER BY day", ids):
                days[r[0]].append(date.fromisoformat(r[1]))
            saved = {u: set() for u in ids}
            for r in c.execute(f"SELECT user_id, day FROM streak_saves WHERE user_id IN ({marks})", ids):
                saved[r[0]].add(date.fromisoformat(r[1]))
            users = {r["user_id"]: dict(r) for r in c.execute(f"SELECT * FROM users WHERE user_id IN ({marks})", ids)}
    board, me = [], None
    for i, r in shown:
        uid = r["user_id"]
        entry = {"rank": i, "name": r["public_name"] or "You (hidden)", "week": int(r["wk"]),
                 "streak": _streak_from(days[uid], users.get(uid) or {}, saved[uid])["current"], "me": uid == user_id,
                 "public": r["public_name"] is not None}
        if entry["me"]:
            me = entry
        if entry["public"]:
            board.append(entry)
    return {"board": board, "me": me}


def wrong_counts(user_id: int) -> dict:
    with conn() as c:
        return {r[0]: r[1] for r in c.execute(
            "SELECT word_id, COUNT(*) FROM reviews WHERE user_id=? AND correct=0 GROUP BY word_id", (user_id,))}


# ── Quiz polls sent by the bot (kept in the DB so it works on serverless) ─────
def save_poll(poll_id: str, user_id: int, chat_id: int, word_id: str, correct: int, left_n: int):
    with _lock, conn() as c:
        c.execute("DELETE FROM polls WHERE created < ?", (time.time() - 7 * 86400,))
        c.execute("INSERT INTO polls(poll_id, user_id, chat_id, word_id, correct, left_n, created) "
                  "VALUES (?,?,?,?,?,?,?)", (poll_id, user_id, chat_id, word_id, correct, left_n, time.time()))


def pop_poll(poll_id: str) -> Optional[dict]:
    with _lock, conn() as c:
        row = c.execute("SELECT * FROM polls WHERE poll_id=?", (poll_id,)).fetchone()
        if row:
            c.execute("DELETE FROM polls WHERE poll_id=?", (poll_id,))
        return dict(row) if row else None


def has_met(user_id: int, word_id: str) -> bool:
    """Has this person seen the word before (a flashcard grade, a quiz or a bot poll)?
    A wrong answer on a word they have never met costs no heart: guessing isn't failing."""
    with conn() as c:
        return c.execute("SELECT 1 FROM reviews WHERE user_id=? AND word_id=? LIMIT 1",
                         (user_id, word_id)).fetchone() is not None


def known_word_ids(user_id: int) -> set:
    with conn() as c:
        return {r[0] for r in c.execute(CARD_IDS, (user_id,))}


# ── Quiz in progress (kept in the DB: a serverless instance can restart mid-quiz) ─
def last_choices(user_id: int, word_id: str, mode: str) -> Optional[dict]:
    """How this word's options were shown to this user last time: {"pos": 2, "wrong": [...]}."""
    with conn() as c:
        row = c.execute("SELECT data FROM last_choices WHERE user_id=? AND word_id=? AND mode=?",
                        (user_id, word_id, mode)).fetchone()
    return json.loads(row[0]) if row else None


def save_last_choices(user_id: int, word_id: str, mode: str, choices: list[dict]):
    data = {"pos": next(i for i, ch in enumerate(choices) if ch["correct"]),
            "wrong": [ch["text"] for ch in choices if not ch["correct"]]}
    with _lock, conn() as c:
        c.execute("""INSERT INTO last_choices(user_id, word_id, mode, data) VALUES (?,?,?,?)
                     ON CONFLICT(user_id, word_id, mode) DO UPDATE SET data=excluded.data""",
                  (user_id, word_id, mode, json.dumps(data, ensure_ascii=False)))


def save_quiz(user_id: int, data: dict):
    blob = json.dumps(data, ensure_ascii=False)
    with _lock, conn() as c:
        c.execute("""INSERT INTO quiz_sessions(user_id, data, updated) VALUES (?,?,?)
                     ON CONFLICT(user_id) DO UPDATE SET data=excluded.data, updated=excluded.updated""",
                  (user_id, blob, time.time()))


def load_quiz(user_id: int) -> Optional[dict]:
    with conn() as c:
        row = c.execute("SELECT data FROM quiz_sessions WHERE user_id=?", (user_id,)).fetchone()
    return json.loads(row[0]) if row else None


def delete_quiz(user_id: int):
    with _lock, conn() as c:
        c.execute("DELETE FROM quiz_sessions WHERE user_id=?", (user_id,))


# ── Level ladder ──────────────────────────────────────────────────────────────
# N5 is open from the start. Each level has four medals (rewards.PATH); earning three of
# them opens the next level: N5 → N4 → N3 → N2 → N1. Always a ladder: a level is open only
# when every level below it is. Once opened, a level stays open.
# A jump-ahead test opens a level directly: 20 questions on the words of the levels below it,
# mixed quiz types, 85% or more. No hearts, one try per level a day.
LADDER = vocab.LEVELS                       # N5, N4, N3, N2, N1
PATH_NEED = 3
TEST_QUESTIONS, TEST_PCT = 20, 85


# ── What a learner knows: ONE rule for the whole app ─────────────────────────
# Home, Progress, the kanji pages, the word page and the level medals all count a word the same way:
#   known    = the latest answer to it (a review or a quiz) was right
#   learning = met (in the cards, or answered once) but not known
#   new      = never met
# A future section (grammar points) should keep the same three states.
FEW = 5
# one row per word, not the whole answer log (thousands of rows for a keen learner)
LATEST_ANSWERS = """SELECT word_id, correct FROM (
    SELECT word_id, correct, ROW_NUMBER() OVER (PARTITION BY word_id ORDER BY ts DESC, id DESC) AS n
    FROM reviews WHERE user_id=?) latest WHERE n=1"""


def _latest(c, user_id: int, ids=None) -> dict:
    """{word_id: latest answer right (1/0)}, for all the user's words or only `ids`"""
    if ids is None:
        return {wid: ok for wid, ok in c.execute(LATEST_ANSWERS, (user_id,))}
    ids = list(ids)
    if not ids:
        return {}
    if len(ids) > FEW:                       # the whole map is asked for anyway on most screens: share it
        every = _latest(c, user_id)
        return {i: every[i] for i in ids if i in every}
    last = {}
    for wid, ok in c.execute(f"SELECT word_id, correct FROM reviews WHERE user_id=? AND word_id IN ({','.join('?' * len(ids))}) "
                             "ORDER BY ts, id", (user_id, *ids)):
        last[wid] = ok
    return last


def word_states(c, user_id: int, ids=None) -> dict:
    """{word_id: "known" | "learning"} for every word met (only `ids` if given); missing = new"""
    last = _latest(c, user_id, ids)
    sql, args = "SELECT word_id FROM cards WHERE user_id=?", [user_id]
    if ids is not None:
        ids = list(ids)
        if not ids:
            return {}
        sql += f" AND word_id IN ({','.join('?' * len(ids))})"
        args += ids
    out = {r[0]: "learning" for r in c.execute(sql, args)}
    for wid, ok in last.items():
        out[wid] = "known" if ok else "learning"
    return out


def known_per_level(c, user_id: int) -> dict:
    """{level: words whose latest answer (quiz or review) was right}"""
    out = {lv: 0 for lv in vocab.LEVELS}
    for wid, ok in _latest(c, user_id).items():
        w = vocab.BY_ID.get(wid)
        if w and ok and w["level"] in out:
            out[w["level"]] += 1
    return out


def item_states(user_id: int, ids: list) -> dict:
    """{id: {"state", "in_deck", "due", "interval", "reps"}} for many items of any kind (see items.py).
    state follows the one rule above; an id never met is there too, as new."""
    ids = list(dict.fromkeys(ids))
    out = {i: {"state": "new", "in_deck": False, "due": None, "interval": 0, "reps": 0} for i in ids}
    if not ids:
        return out
    with conn() as c:
        for r in c.execute(f"SELECT word_id, due, ivl, reps FROM cards WHERE user_id=? AND word_id IN ({','.join('?' * len(ids))})",
                           (user_id, *ids)):
            out[r["word_id"]].update(in_deck=True, due=r["due"], interval=r["ivl"], reps=r["reps"])
        for i, st in word_states(c, user_id, ids).items():
            out[i]["state"] = st
    return out


def met_words(user_id: int) -> list:
    """Every word id met (in the cards or answered), the most recently seen first"""
    with conn() as c:
        last = {r[0]: r[1] for r in c.execute("SELECT word_id, MAX(ts) FROM reviews WHERE user_id=? GROUP BY word_id", (user_id,))}
        for wid, t in c.execute("SELECT word_id, last_review FROM cards WHERE user_id=?", (user_id,)):
            last[wid] = max(last.get(wid) or 0, t or 0)
    return sorted(last, key=lambda w: -(last[w] or 0))


def met_today(user_id: int) -> list:
    """Word ids (from the word lists) answered today or added to the cards today, newest first"""
    user = get_user(user_id) or ensure_user(user_id)
    day = today(user).isoformat()
    with conn() as c:
        rows = c.execute("SELECT word_id, MAX(ts) t FROM reviews WHERE user_id=? AND day=? GROUP BY word_id ORDER BY t DESC",
                         (user_id, day)).fetchall()
        added = c.execute("SELECT word_id FROM cards WHERE user_id=? AND added=?", (user_id, day)).fetchall()
    out = list(dict.fromkeys([r[0] for r in rows] + [r[0] for r in added]))
    return [w for w in out if w in vocab.BY_ID]


def word_record(user_id: int, word_id: str) -> dict:
    """The word page's "you and this word": state, the card, and every answer so far"""
    with conn() as c:
        card = c.execute("SELECT ivl, due, reps FROM cards WHERE user_id=? AND word_id=?",
                         (user_id, word_id)).fetchone()
        rows = c.execute("SELECT day, correct FROM reviews WHERE user_id=? AND word_id=? ORDER BY ts",
                         (user_id, word_id)).fetchall()
    state = "new"
    if card or rows:
        state = "known" if rows and rows[-1][1] else "learning"
    misses = [r[0] for r in rows if not r[1]]
    return {"state": state, "in_cards": bool(card), "due": card["due"] if card else None,
            "interval": round(card["ivl"]) if card else 0,
            "answers": len(rows), "right": sum(1 for r in rows if r[1]),
            "last_miss": misses[-1] if misses else None}


def levels(user_id: int, user: Optional[dict] = None, news: bool = False) -> dict:
    """{"unlocked": [...], "next": "N4" or None, "current": "N5", "path": {"N5": [medal ids owned]…},
    "need": 3, "just_unlocked": "N4" or None}
    Any screen can be the first to see that a level opened. It is kept (counter level_news) until the one that
    tells the learner asks with `news`, so the message is never lost and comes once."""
    user = user or get_user(user_id) or {}
    with conn() as c:
        owned = {r[0] for r in c.execute(BADGES, (user_id,))}
        counts = counters(c, user_id)
    tries = {k[6:]: v for k, v in counts.items() if k.startswith("place:")}
    day = today(user).toordinal()
    tested = [lv for lv in LADDER[1:] if int(tries.get(lv) or 0) == day]
    kept = {x for x in (user.get("unlocked") or "").split(",") if x}
    path = {lv: [m for m in (f"{lv.lower()}_words", f"{lv.lower()}_ace", f"{lv.lower()}_allround",
                             f"grad_{lv.lower()}") if m in owned] for lv in LADDER}
    unlocked = [LADDER[0]]
    for lv in LADDER[1:]:                     # climb: 3 medals of the level below, or opened before
        if len(path[unlocked[-1]]) >= PATH_NEED or lv in kept:
            unlocked.append(lv)
        else:
            break
    fresh = [lv for lv in unlocked[1:] if lv not in kept]
    just = fresh[-1] if fresh else None
    changes = {}
    if fresh:                                 # remember it: opened levels stay open
        changes["unlocked"] = ",".join(unlocked)
    if user.get("level") and user["level"] not in unlocked:     # a level that isn't open: back to the top open one
        changes["level"] = unlocked[-1]
    waiting = int(counts.get("level_news") or 0)                # LADDER index of a level not told about yet
    keep = 0 if news else LADDER.index(just) if just else waiting
    if news and waiting and not just:
        just = LADDER[waiting]
    if changes or keep != waiting:
        with _lock, conn() as c:
            if changes:
                c.execute(f"UPDATE users SET {', '.join(f'{k}=?' for k in changes)} WHERE user_id=?",
                          (*changes.values(), user_id))
            if keep != waiting:
                c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,'level_news',?)
                             ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value""", (user_id, keep))
        user.update(changes)
    nxt = LADDER[len(unlocked)] if len(unlocked) < len(LADDER) else None
    return {"unlocked": unlocked, "next": nxt, "current": unlocked[-1] if nxt else None,
            "path": path, "need": PATH_NEED, "just_unlocked": just,
            "test": {"questions": TEST_QUESTIONS, "pct": TEST_PCT, "tried_today": tested}}


def start_level_test(user_id: int, target: str) -> list[str]:
    """A jump-ahead test for a locked level: uses up today's try, returns the levels it covers."""
    user = get_user(user_id) or {}
    info = levels(user_id, user)
    if target not in LADDER[1:] or target in info["unlocked"]:
        raise ValueError("That level is already open.")
    if target in info["test"]["tried_today"]:
        raise ValueError("You tried this test today. Come back tomorrow.")
    with _lock, conn() as c:
        c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,?)
                     ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value""",
                  (user_id, f"place:{target}", today(user).toordinal()))
    return list(LADDER[:LADDER.index(target)])


def pass_level_test(user_id: int, target: str) -> dict:
    """Passed: the level and every level under it open, and it becomes the user's level."""
    user = get_user(user_id) or {}
    kept = [x for x in (user.get("unlocked") or "").split(",") if x]
    opened = [lv for lv in LADDER if lv in kept or LADDER.index(lv) <= LADDER.index(target)]
    with _lock, conn() as c:
        c.execute("UPDATE users SET unlocked=?, level=? WHERE user_id=?", (",".join(opened), target, user_id))
    return levels(user_id)


# ── Hearts ────────────────────────────────────────────────────────────────────
# Like Duolingo: 5 hearts; a wrong answer in a quiz costs one. One comes back every 4 hours,
# all of them come back each new day, reviews earn them back (1 per 10 cards), and paw points
# can buy a full refill. With no hearts left a quiz can't start (reviews are always free).
HEARTS_MAX = 10
HEART_EVERY = 4 * 3600
HEART_REVIEWS = 10                              # reviews that earn one heart
REFILL_COST = 100                               # paw points for a full refill


def hearts(user_id: int, user: Optional[dict] = None, now: float | None = None) -> dict:
    """{"hearts", "max", "next_in" (seconds to the next heart, or None when full)}; refills first."""
    user = user or get_user(user_id) or {}
    now = now or time.time()
    day = today(user).isoformat()
    h, at = user.get("hearts"), user.get("hearts_at") or now
    h = HEARTS_MAX if h is None else int(h)
    if user.get("hearts_day") != day:            # a new day: all hearts back (gifted extras stay)
        h, at = max(HEARTS_MAX, h), now
    elif h < HEARTS_MAX:
        gained = int((now - at) // HEART_EVERY)
        if gained:
            h, at = min(HEARTS_MAX, h + gained), at + gained * HEART_EVERY
    if h >= HEARTS_MAX:
        at = now
    # with full hearts the refill clock doesn't matter (change_hearts starts it), so it alone is no reason to write
    if (h, day) != (user.get("hearts"), user.get("hearts_day")) or (h < HEARTS_MAX and at != user.get("hearts_at")):
        with _lock, conn() as c:
            c.execute("UPDATE users SET hearts=?, hearts_at=?, hearts_day=? WHERE user_id=?", (h, at, day, user_id))
        if user:
            user.update(hearts=h, hearts_at=at, hearts_day=day)
    return {"hearts": h, "max": HEARTS_MAX, "next_in": None if h >= HEARTS_MAX else max(0, int(at + HEART_EVERY - now)),
            "refill_cost": REFILL_COST}


def review_heart(user_id: int) -> bool:
    """A review was graded: every HEART_REVIEWS reviews earn a heart back (when not full)."""
    with _lock, conn() as c:
        c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?, 'heart_reviews', 1)
                     ON CONFLICT(user_id, key) DO UPDATE SET value=counters.value+1""", (user_id,))
        n = c.execute("SELECT value FROM counters WHERE user_id=? AND key='heart_reviews'", (user_id,)).fetchone()[0]
    if n % HEART_REVIEWS or hearts(user_id)["hearts"] >= HEARTS_MAX:
        return False
    change_hearts(user_id, +1)
    return True


def change_hearts(user_id: int, delta: int, gift: bool = False) -> dict:
    """Lose (negative) or earn hearts; never below 0. Earned hearts stop at the maximum, but a
    gift from the owner goes above it, and hearts above the maximum are kept until used."""
    cur = hearts(user_id)
    h = cur["hearts"] + delta if gift else max(0, min(max(HEARTS_MAX, cur["hearts"]), cur["hearts"] + delta))
    with _lock, conn() as c:
        if cur["hearts"] >= HEARTS_MAX and h < HEARTS_MAX:      # the refill clock starts now
            c.execute("UPDATE users SET hearts=?, hearts_at=? WHERE user_id=?", (h, time.time(), user_id))
        else:
            c.execute("UPDATE users SET hearts=? WHERE user_id=?", (h, user_id))
    return hearts(user_id)


def find_user(who: str) -> Optional[int]:
    """A user id from a Telegram id ("123456789") or a username ("@name" or "name")."""
    who = (who or "").strip()
    if who.lstrip("-").isdigit():
        return int(who) if get_user(int(who)) else None
    name = who.lstrip("@").lower()
    if not name:
        return None
    with conn() as c:
        row = c.execute("SELECT user_id FROM users WHERE LOWER(username)=?", (name,)).fetchone()
    return row["user_id"] if row else None


def gift_hearts(user_id: int, n: int) -> dict:
    """The owner gives a user n extra hearts (they can go above the daily maximum)."""
    if not get_user(user_id):
        raise KeyError(user_id)
    if not 1 <= n <= 10_000:
        raise ValueError("between 1 and 10000")
    return change_hearts(user_id, n, gift=True)


def gift_hearts_all(n: int, campaign: str) -> dict:
    """The owner gives every user n extra hearts, once per campaign: a user who already got this
    campaign's gift is skipped, so a second tap (or a retry after a timeout) never doubles it."""
    if not 1 <= n <= 10_000:
        raise ValueError("between 1 and 10000")
    key = f"gift_all:{campaign}"
    with conn() as c:
        ids = [r["user_id"] for r in c.execute("SELECT user_id FROM users ORDER BY user_id")]
    given = skipped = 0
    for uid in ids:
        with _lock, conn() as c:
            fresh = c.execute("INSERT INTO counters(user_id, key, value) VALUES (?, ?, ?) "
                              "ON CONFLICT(user_id, key) DO NOTHING RETURNING key", (uid, key, n)).fetchone()
        if not fresh:
            skipped += 1
            continue
        change_hearts(uid, n, gift=True)
        given += 1
    return {"given": given, "skipped": skipped}


def gift_all_done(campaign: str) -> int:
    """How many users already got this campaign's gift."""
    with conn() as c:
        return c.execute("SELECT count(*) FROM counters WHERE key=? AND user_id >= 0",
                         (f"gift_all:{campaign}",)).fetchone()[0]


def quiz_history(user_id: int) -> dict:
    """{word_id: (last time asked, last answer right?)} for quizzes in the app and the bot."""
    out = {}
    with conn() as c:
        for r in c.execute("""SELECT word_id, ts, correct FROM reviews
                              WHERE user_id=? AND (kind LIKE ? OR kind=?) ORDER BY ts""",
                           (user_id, "quiz:%", "bot:poll")):
            out[r[0]] = (r[1], bool(r[2]))
    return out


# last: moving old progress needs the functions above
if IS_PG:
    _start = _Start()
    _start.start()
elif not _is_set_up():
    init()
