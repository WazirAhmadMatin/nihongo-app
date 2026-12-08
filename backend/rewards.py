"""Badges, paw points, Nap Days and streak rescues.

Everything here runs inside the request's single database transaction
(userdb.request_scope), so checking badges adds a few statements, not trips.

Concurrent requests (review grades are saved in parallel) are safe: every
"only once" step is an INSERT ... ON CONFLICT DO NOTHING RETURNING, so exactly
one request wins it.
"""
import time
from datetime import date, timedelta
from functools import cached_property

import userdb
from userdb import conn, study_days, _streak_from

# ── Catalog ────────────────────────────────────────────────────────────────────
# id: (family, tier, needs). Names, pictures and hints live in the app (badges.js).
TIERS = {"bronze": 10, "silver": 25, "gold": 50, "sakura": 100}       # paw points
BADGES = {
    # streak: days in a row
    "warm_paws":         ("streak",   "bronze", ()),
    "one_week":          ("streak",   "silver", ()),
    "monthly_master":    ("streak",   "gold",   ()),
    "hundred_days":      ("streak",   "sakura", ()),
    "iron_paws":         ("rescue",   "gold",   ()),
    "year_cat":          ("streak",   "sakura", ("iron_paws",)),
    # accuracy: quizzes of 10+ questions
    "sharp_whiskers":    ("accuracy", "bronze", ()),
    "perfect_pounce":    ("accuracy", "silver", ()),
    "clean_paws":        ("accuracy", "gold",   ()),
    "unbroken_thread":   ("accuracy", "sakura", ("one_week",)),
    "comeback_cat":      ("accuracy", "silver", ()),
    # speed: Flash Mode (5 s) quizzes of 10+ questions
    "quick_kitten":      ("speed",    "bronze", ()),
    "cheetah_cub":       ("speed",    "silver", ()),
    "cheetah":           ("speed",    "gold",   ("perfect_pounce",)),
    "lightning_cheetah": ("speed",    "sakura", ("monthly_master",)),
    # review (spaced repetition)
    "inbox_zero":        ("review",   "bronze", ()),
    "clean_week":        ("review",   "silver", ()),
    "long_memory":       ("review",   "silver", ()),
    "elephant_cat":      ("review",   "gold",   ("long_memory",)),
    "old_friend":        ("review",   "gold",   ()),
    # rescue
    "phoenix_cat":       ("rescue",   "silver", ()),
    "dragon_cat":        ("rescue",   "sakura", ()),
    "never_give_up":     ("rescue",   "gold",   ()),
}
PHOENIX_LEVELS = (1, 3, 10, 25)        # rescues for each level of Phoenix Cat

STREAK_GOALS = {"warm_paws": 3, "one_week": 7, "monthly_master": 30, "hundred_days": 100, "year_cat": 365}
QUIZ_MIN = 10                          # questions a quiz needs to count for badges and rescues
FLASH = 5                              # seconds per question in Flash Mode
MAX_NAPS = 2

# Rescue challenge for one missed day, harder for longer streaks
RESCUES = {
    #          quizzes  max seconds  min %  different modes  reviews cleared  paw cost
    "quick":   dict(need=1, secs=10, pct=80, modes=False, reviews=False, cost=30),
    "flash":   dict(need=2, secs=5,  pct=80, modes=False, reviews=False, cost=60),
    "triple":  dict(need=3, secs=10, pct=80, modes=True,  reviews=False, cost=100),
    "dragon":  dict(need=3, secs=5,  pct=85, modes=False, reviews=True,  cost=150),
}
MODE_BITS = {"meaning": 1, "reverse": 2, "reading": 4, "cloze": 8}
RESCUE_EVERY = 7                       # days between rescues


def rescue_tier(streak_len: int) -> str | None:
    if streak_len < 2:
        return None
    return "quick" if streak_len < 7 else "flash" if streak_len < 30 else "triple" if streak_len < 100 else "dragon"


# ── Small helpers ──────────────────────────────────────────────────────────────
def _counters(c, uid) -> dict:
    return {r[0]: r[1] for r in c.execute("SELECT key, value FROM counters WHERE user_id=?", (uid,))}


def _set(c, uid, key, value):
    c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,?)
                 ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value""", (uid, key, int(value)))


def _add(c, uid, key, n=1):
    c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,?)
                 ON CONFLICT(user_id, key) DO UPDATE SET value=counters.value+excluded.value""", (uid, key, int(n)))


def _once(c, uid, key) -> bool:
    """True the first time this key is seen for the user, False after (even across parallel requests)."""
    return c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,1)
                        ON CONFLICT(user_id, key) DO NOTHING RETURNING key""", (uid, "once:" + key)).fetchone() is not None


def _paw(c, uid, ref, delta) -> bool:
    return c.execute("""INSERT INTO paw_ledger(user_id, ref, delta, ts) VALUES (?,?,?,?)
                        ON CONFLICT(user_id, ref) DO NOTHING RETURNING ref""",
                     (uid, ref, int(delta), time.time())).fetchone() is not None


def paw_balance(c, uid) -> int:
    return int(c.execute("SELECT COALESCE(SUM(delta),0) FROM paw_ledger WHERE user_id=?", (uid,)).fetchone()[0])


def _owned(c, uid) -> dict:
    return {r[0]: {"level": r[1], "at": r[2]} for r in c.execute(
        "SELECT badge_id, level, earned_at FROM badges WHERE user_id=?", (uid,))}


def _award(c, uid, owned, bid, new, level=1):
    """Give a badge (or raise its level) once; points go with it."""
    if level == 1:
        if bid in owned:
            return
        if not c.execute("""INSERT INTO badges(user_id, badge_id, level, earned_at) VALUES (?,?,1,?)
                            ON CONFLICT(user_id, badge_id) DO NOTHING RETURNING badge_id""",
                         (uid, bid, time.time())).fetchone():
            return
    else:
        if owned.get(bid, {}).get("level", 0) >= level:
            return
        if not c.execute("UPDATE badges SET level=?, earned_at=? WHERE user_id=? AND badge_id=? AND level<? RETURNING badge_id",
                         (level, time.time(), uid, bid, level)).fetchone():
            return
    owned[bid] = {"level": level, "at": time.time()}
    _paw(c, uid, f"badge:{bid}:{level}", TIERS[BADGES[bid][1]])
    new.append({"id": bid, "level": level})


class Facts:
    """What the badge rules look at, each read from the DB only if a rule needs it."""
    def __init__(self, c, uid, user=None):
        self.c, self.uid = c, uid
        self.user = user or userdb.get_user(uid) or userdb.ensure_user(uid)
        self.today = userdb.today(self.user)

    @cached_property
    def counters(self):
        return _counters(self.c, self.uid)

    @cached_property
    def owned(self):
        return _owned(self.c, self.uid)

    @cached_property
    def _days(self):
        return study_days(self.c, self.uid)

    @cached_property
    def streak(self):
        days, saved = self._days
        return _streak_from(days, self.user, saved)

    @cached_property
    def pure_best(self):
        """Longest run of days actually studied, with no Nap Day or rescue in it."""
        return _streak_from(self._days[0], self.user)["best"]

    @cached_property
    def known(self):
        return self.c.execute("SELECT COUNT(*) FROM cards WHERE user_id=? AND ivl>=?",
                              (self.uid, userdb.MASTERED_DAYS)).fetchone()[0]

    def n(self, key):
        return int(self.counters.get(key, 0))

    def refresh(self):
        for k in ("counters", "_days", "streak", "pure_best", "known"):
            self.__dict__.pop(k, None)


# ── Rules ──────────────────────────────────────────────────────────────────────
# Each group runs when something it looks at may have changed. Order matters:
# a badge comes before the badges that need it.
def _streak_rules(f: Facts, new: list):
    c, uid, owned = f.c, f.uid, f.owned
    best = f.streak["best"]
    if f.pure_best >= 100:
        _award(c, uid, owned, "iron_paws", new)
    for bid, goal in STREAK_GOALS.items():
        if best >= goal and all(p in owned for p in BADGES[bid][2]):
            _award(c, uid, owned, bid, new)
    t = f.n("never_give_up_after")
    if t and f.streak["current"] > t:
        _award(c, uid, owned, "never_give_up", new)


def _quiz_rules(f: Facts, new: list):
    c, uid, owned = f.c, f.uid, f.owned
    if f.n("q80"):
        _award(c, uid, owned, "sharp_whiskers", new)
    if f.n("q100"):
        _award(c, uid, owned, "perfect_pounce", new)
    if f.n("q100") >= 5:
        _award(c, uid, owned, "clean_paws", new)
    if f.n("best_run") >= 50 and "one_week" in owned:
        _award(c, uid, owned, "unbroken_thread", new)
    if f.n("comeback") >= 20:
        _award(c, uid, owned, "comeback_cat", new)
    if f.n("flash80"):
        _award(c, uid, owned, "quick_kitten", new)
    if f.n("flash90"):
        _award(c, uid, owned, "cheetah_cub", new)
    if f.n("flash_gold") and "perfect_pounce" in owned:
        _award(c, uid, owned, "cheetah", new)
    if f.n("flash_gold") >= 10 and "monthly_master" in owned:
        _award(c, uid, owned, "lightning_cheetah", new)


def _review_rules(f: Facts, new: list):
    c, uid, owned = f.c, f.uid, f.owned
    if f.n("inbox_days"):
        _award(c, uid, owned, "inbox_zero", new)
    if f.n("inbox_best") >= 7:
        _award(c, uid, owned, "clean_week", new)
    if f.n("old_friend"):
        _award(c, uid, owned, "old_friend", new)


def _memory_rules(f: Facts, new: list):
    if f.known >= 100:
        _award(f.c, f.uid, f.owned, "long_memory", new)
    if f.known >= 1000 and "long_memory" in f.owned:
        _award(f.c, f.uid, f.owned, "elephant_cat", new)


def _rescue_rules(f: Facts, new: list):
    n = f.n("rescues_played")
    for lv, goal in enumerate(PHOENIX_LEVELS, 1):
        if n >= goal:
            _award(f.c, f.uid, f.owned, "phoenix_cat", new, level=lv)
    if f.n("dragon_played"):
        _award(f.c, f.uid, f.owned, "dragon_cat", new)


def _daily(f: Facts, new: list):
    """Once a day you study: +1 paw point, and a Nap Day for every 7 days in a row."""
    if not f.streak["studied_today"]:
        return
    c, uid, day = f.c, f.uid, f.today.isoformat()
    _paw(c, uid, f"day:{day}", 1)
    cur = f.streak["current"]
    if cur >= 7 and cur % 7 == 0 and f.n("naps") < MAX_NAPS and _once(c, uid, f"nap:{day}"):
        _add(c, uid, "naps", 1)
        f.refresh()
        new.append({"id": "nap_day", "level": 1})


def check_all(f: Facts, new: list):
    _streak_rules(f, new)
    _quiz_rules(f, new)
    _review_rules(f, new)
    _memory_rules(f, new)
    _rescue_rules(f, new)
    _daily(f, new)
    _streak_rules(f, new)            # again: a badge above may unlock a streak one (and back)
    _quiz_rules(f, new)


# ── Missed days: Nap Day first, then a rescue challenge ───────────────────────
def settle(f: Facts) -> dict:
    """Run when the app opens. If yesterday was missed but the day before was
    studied, a Nap Day covers it; otherwise today you can rescue the streak."""
    c, uid, t = f.c, f.uid, f.today
    y = t - timedelta(days=1)
    days, saved = f._days
    present = set(days) | saved
    if y in present or (y - timedelta(days=1)) not in present:
        return {}
    # length of the run that ended the day before yesterday
    run, d = 0, y - timedelta(days=1)
    while d in present:
        run += 1
        d -= timedelta(days=1)
    if f.n("naps") > 0 and c.execute(
            "INSERT INTO streak_saves(user_id, day, kind) VALUES (?,?,'nap') ON CONFLICT(user_id, day) DO NOTHING RETURNING day",
            (uid, y.isoformat())).fetchone():
        _add(c, uid, "naps", -1)
        f.refresh()
        return {"nap_used": y.isoformat()}
    tier = rescue_tier(run)
    if not tier or t.toordinal() - f.n("rescue_last") < RESCUE_EVERY:
        return {}
    if f.n("rescue_for") != y.toordinal():
        for k, v in (("rescue_for", y.toordinal()), ("rescue_streak", run), ("rescue_done", 0), ("rescue_modes", 0)):
            _set(c, uid, k, v)
        f.refresh()
    return {}


def rescue_status(f: Facts) -> dict | None:
    """Today's rescue challenge, if one is open."""
    y = f.today - timedelta(days=1)
    if f.n("rescue_for") != y.toordinal() or y in (set(f._days[0]) | f._days[1]):
        return None
    tier = rescue_tier(f.n("rescue_streak"))
    if not tier:
        return None
    r = RESCUES[tier]
    modes = [m for m, b in MODE_BITS.items() if f.n("rescue_modes") & b]
    out = {"tier": tier, "streak": f.n("rescue_streak"), "missed": y.isoformat(),
           "need": r["need"], "done": min(f.n("rescue_done"), r["need"]), "time_limit": r["secs"],
           "min_pct": r["pct"], "different_modes": r["modes"], "modes_done": modes,
           "needs_reviews": r["reviews"], "cost": r["cost"], "min_questions": QUIZ_MIN}
    if r["reviews"]:
        out["due"] = _due_today(f)
    return out


def _due_today(f: Facts) -> int:
    return f.c.execute("SELECT COUNT(*) FROM cards WHERE user_id=? AND due<=?",
                       (f.uid, f.today.isoformat())).fetchone()[0]


def _finish_rescue(f: Facts, kind: str, new: list) -> bool:
    c, uid = f.c, f.uid
    y = date.fromordinal(f.n("rescue_for"))
    if not c.execute("INSERT INTO streak_saves(user_id, day, kind) VALUES (?,?,?) ON CONFLICT(user_id, day) DO NOTHING RETURNING day",
                     (uid, y.isoformat(), kind)).fetchone():
        return False
    tier = rescue_tier(f.n("rescue_streak"))
    _set(c, uid, "rescue_for", 0)
    _set(c, uid, "rescue_last", f.today.toordinal())
    if kind == "rescue":
        _add(c, uid, "rescues_played", 1)
        if tier == "dragon":
            _add(c, uid, "dragon_played", 1)
    f.refresh()
    # Never Give Up: beat this restored streak on a later day (today's study doesn't count)
    st = f.streak
    _set(c, uid, "never_give_up_after", max(st["best"], st["current"] + (0 if st["studied_today"] else 1)))
    f.refresh()
    new.append({"id": "rescued", "level": 1})
    _rescue_rules(f, new)
    _streak_rules(f, new)
    return True


def _try_complete(f: Facts, new: list):
    st = rescue_status(f)
    if st and st["done"] >= st["need"] and (not st["needs_reviews"] or st["due"] == 0):
        _finish_rescue(f, "rescue", new)


def pay_rescue(uid: int) -> dict:
    with conn() as c:
        f = Facts(c, uid)
        st = rescue_status(f)
        if not st:
            raise ValueError("There's no streak to rescue today.")
        if paw_balance(c, uid) < st["cost"]:
            raise ValueError("Not enough paw points.")
        new = []
        if not _paw(c, uid, f"rescue:{st['missed']}", -st["cost"]):
            raise ValueError("Already paid.")
        _finish_rescue(f, "paid", new)
        return {"ok": True, "new_badges": new, "paw": paw_balance(c, uid), "streak": f.streak}


# ── Events from the app ────────────────────────────────────────────────────────
def on_open(uid: int, user: dict = None) -> dict:
    """App opened (/me): settle a missed day, check every badge once a day."""
    with conn() as c:
        f = Facts(c, uid, user)
        events = settle(f)
        new = []
        # every badge once a day, and again once you've studied that day
        if _once(c, uid, f"full:{f.today.isoformat()}:{int(f.streak['studied_today'])}"):
            check_all(f, new)
        return {**events, "new_badges": new, **summary(f)}


def summary(f: Facts) -> dict:
    return {"paw": paw_balance(f.c, f.uid), "naps": f.n("naps"), "rescue": rescue_status(f)}


def on_answer(uid: int, q: dict, ok: bool, word_id: str):
    """Every quiz answer: the run of right answers across quizzes, and Comeback Cat."""
    with conn() as c:
        q["run"] = q.get("run", 0) + 1 if ok else 0
        _set(c, uid, "run", q["run"])
        if q["run"] > q.get("best_run", 0):
            q["best_run"] = q["run"]
            c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?, 'best_run', ?)
                         ON CONFLICT(user_id, key) DO UPDATE SET value=MAX(counters.value, excluded.value)"""
                      if not userdb.IS_PG else
                      """INSERT INTO counters(user_id, key, value) VALUES (?, 'best_run', ?)
                         ON CONFLICT(user_id, key) DO UPDATE SET value=GREATEST(counters.value, excluded.value)""",
                      (uid, q["run"]))
        if ok and q.get("missed_before", {}).get(word_id):
            q["missed_before"].pop(word_id)        # each word counts once per quiz
            _add(c, uid, "comeback", 1)


def on_quiz_start(uid: int) -> dict:
    with conn() as c:
        cs = _counters(c, uid)
    return {"run": int(cs.get("run", 0)), "best_run": int(cs.get("best_run", 0))}


def on_quiz_end(uid: int, s: dict, mode: str) -> list:
    """A quiz finished: accuracy and speed badges, perfect-quiz points, rescue progress."""
    with conn() as c:
        f = Facts(c, uid)
        new = []
        if s["total"] >= QUIZ_MIN:
            pct, avg = s["pct"], s.get("avg_ms")
            flash = 0 < s["time_limit"] <= FLASH
            if pct >= 80:
                _add(c, uid, "q80")
            if pct == 100:
                _add(c, uid, "q100")
                _paw(c, uid, f"perfect:{time.time():.6f}", 5)
            if flash and pct >= 80:
                _add(c, uid, "flash80")
            if flash and pct >= 90 and avg is not None and avg < 3000:
                _add(c, uid, "flash90")
            if flash and pct == 100 and avg is not None and avg < 2500:
                _add(c, uid, "flash_gold")
            # rescue challenge
            st = rescue_status(f)
            if st and 0 < s["time_limit"] <= st["time_limit"] and pct >= st["min_pct"]:
                bit = MODE_BITS.get(mode, 0)
                if not st["different_modes"] or not f.n("rescue_modes") & bit:
                    _add(c, uid, "rescue_done")
                    if bit:
                        _set(c, uid, "rescue_modes", f.n("rescue_modes") | bit)
            f.refresh()
        _quiz_rules(f, new)
        _streak_rules(f, new)
        _daily(f, new)
        _try_complete(f, new)
        return {"new_badges": new, **summary(f)}


def on_grade(uid: int, user: dict, g: int, old_card: dict | None, new_interval: float) -> dict:
    """A review was graded: Inbox Zero, Old Friend, Long Memory, the day's streak."""
    with conn() as c:
        f = Facts(c, uid, user)
        new = []
        day = f.today
        if g > 0 and old_card and old_card.get("added") and \
                date.fromisoformat(old_card["added"]) <= day - timedelta(days=180):
            _set(c, uid, "old_friend", 1)
        # all reviews done and today's new words learned
        if f.n("inbox_last") != day.toordinal():
            new_today = c.execute("SELECT COALESCE(new_words,0) FROM activity WHERE user_id=? AND day=?",
                                  (uid, day.isoformat())).fetchone()
            if (new_today[0] if new_today else 0) >= (f.user.get("new_per_day") or 0) and _due_today(f) == 0 \
                    and _once(c, uid, f"inbox:{day.isoformat()}"):
                run = f.n("inbox_run") + 1 if f.n("inbox_last") == day.toordinal() - 1 else 1
                _set(c, uid, "inbox_last", day.toordinal())
                _set(c, uid, "inbox_run", run)
                _set(c, uid, "inbox_best", max(run, f.n("inbox_best")))
                _add(c, uid, "inbox_days")
        f.refresh()
        _review_rules(f, new)
        if new_interval >= userdb.MASTERED_DAYS:
            _memory_rules(f, new)
        if _once(c, uid, f"streakday:{day.isoformat()}"):
            _streak_rules(f, new)
            _quiz_rules(f, new)
            _daily(f, new)
        _try_complete(f, new)
        return {"new_badges": new}


def badges(uid: int) -> dict:
    """Everything for the Badges shelf: what you own and how close you are to the rest."""
    with conn() as c:
        f = Facts(c, uid)
        settle(f)
        new = []
        check_all(f, new)
        n, best = f.n, f.streak["best"]
        prog = {bid: (best, g) for bid, g in STREAK_GOALS.items()}
        prog.update({
            "iron_paws": (f.pure_best, 100),
            "sharp_whiskers": (n("q80"), 1), "perfect_pounce": (n("q100"), 1), "clean_paws": (n("q100"), 5),
            "unbroken_thread": (n("best_run"), 50), "comeback_cat": (n("comeback"), 20),
            "quick_kitten": (n("flash80"), 1), "cheetah_cub": (n("flash90"), 1),
            "cheetah": (n("flash_gold"), 1), "lightning_cheetah": (n("flash_gold"), 10),
            "inbox_zero": (n("inbox_days"), 1), "clean_week": (n("inbox_best"), 7),
            "long_memory": (f.known, 100), "elephant_cat": (f.known, 1000), "old_friend": (n("old_friend"), 1),
            "phoenix_cat": (n("rescues_played"), next((g for g in PHOENIX_LEVELS if g > n("rescues_played")), PHOENIX_LEVELS[-1])),
            "dragon_cat": (n("dragon_played"), 1),
            "never_give_up": (1 if n("never_give_up_after") else 0, 1),
        })
        return {
            "owned": f.owned,
            "catalog": {bid: {"family": fam, "tier": tier, "needs": list(needs)} for bid, (fam, tier, needs) in BADGES.items()},
            "progress": {bid: {"value": min(v, g), "goal": g} for bid, (v, g) in prog.items()},
            "phoenix_levels": PHOENIX_LEVELS,
            "streak": f.streak, "new_badges": new, **summary(f),
        }
