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
TIERS = {"bronze": 40, "silver": 100, "gold": 200, "sakura": 400}      # paw points (whole numbers, ×4 since Dec 2026)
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

    # ── wave 3 ──
    # challenge: harder quizzes
    "grad_n5":           ("path",     "bronze", ()),
    "grad_n4":           ("path",     "silver", ()),
    "grad_n3":           ("path",     "gold",   ()),
    "grad_n2":           ("path",     "gold",   ()),
    "grad_n1":           ("path",     "sakura", ()),
    "calm_under_fire":   ("challenge", "gold",   ()),
    "four_seasons":      ("challenge", "gold",   ()),
    "kanji_hunter":      ("challenge", "silver", ()),
    # topics
    "topic_explorer":    ("topics",   "bronze", ()),
    "topic_master":      ("topics",   "silver", ()),
    "foodie_cat":        ("topics",   "gold",   ("topic_master",)),
    "traveller_cat":     ("topics",   "gold",   ("topic_master",)),
    "curious_cat":       ("topics",   "bronze", ()),
    # goals
    "goal_setter":       ("goals",    "bronze", ()),
    "countdown_cat":     ("goals",    "gold",   ("goal_setter",)),
    "exam_ready":        ("goals",    "sakura", ()),
    # combos: own these badges together
    "ninja_cat":         ("combo",    "sakura", ("cheetah", "perfect_pounce", "monthly_master")),
    "samurai_cat":       ("combo",    "sakura", ("unbroken_thread", "calm_under_fire", "grad_n3")),
    "scholar_cat":       ("combo",    "sakura", ("four_seasons", "kanji_hunter", "word_collector:3")),
    "phoenix_master":    ("combo",    "sakura", ("phoenix_cat:3", "never_give_up", "dragon_cat")),
    "shadow_cat":        ("combo",    "sakura", ("night_owl", "early_bird", "hundred_days")),
    "sensei_cat":        ("combo",    "sakura", ("elephant_cat", "topic_master", "scholar_cat")),
    "festival_cat":      ("combo",    "sakura", ()),          # 4 seasonal badges in one year

    # ── wave 4 ──
    "new_year_cat":      ("seasonal", "silver", ()),
    "sakura_season":     ("seasonal", "gold",   ()),
    "summer_festival":   ("seasonal", "silver", ()),
    "tsukimi_cat":       ("seasonal", "silver", ()),
    "weekend_warrior":   ("seasonal", "gold",   ()),
    "jlpt_day":          ("seasonal", "silver", ()),
    "first_step":        ("fun",      "bronze", ()),
    "word_collector":    ("fun",      "silver", ()),          # levels at 100, 500, 1,000, 5,000 words
    "night_owl":         ("fun",      "bronze", ()),
    "early_bird":        ("fun",      "bronze", ()),
    # secret: hidden until earned
    "butterfingers":     ("secret",   "bronze", ()),
    "lucky_cat":         ("secret",   "silver", ()),
    "dj_cat":            ("secret",   "gold",   ()),
    "night_marathon":    ("secret",   "bronze", ()),
    "comeback_kid":      ("secret",   "gold",   ()),
    "midnight_cat":      ("secret",   "silver", ()),
    "lunch_break":       ("secret",   "bronze", ()),
    "friday_13":         ("secret",   "silver", ()),
    "cat_day":           ("secret",   "silver", ()),
    "birthday_cat":      ("secret",   "silver", ()),
    "lucky_seven":       ("secret",   "silver", ()),
    "same_again":        ("secret",   "silver", ()),
    "zero_hero":         ("secret",   "bronze", ()),
    "phoenix_quiz":      ("secret",   "gold",   ()),
    "photo_finish":      ("secret",   "gold",   ()),
    "lightning_paws":    ("secret",   "silver", ()),
    "overthinker":       ("secret",   "bronze", ()),
    "hat_trick":         ("secret",   "gold",   ()),
    "marathon_cat":      ("secret",   "sakura", ()),
    "cat_lover":         ("secret",   "bronze", ()),
    "crazy_cat_lover":   ("secret",   "gold",   ("cat_lover",)),
    "silent_study":      ("secret",   "bronze", ()),
    "panic_lover":       ("secret",   "silver", ()),
    "pet_the_cat":       ("secret",   "bronze", ()),
    "annoyed_cat":       ("secret",   "bronze", ("pet_the_cat",)),
    "detective":         ("secret",   "bronze", ()),
    "night_mode":        ("secret",   "bronze", ()),
    "explorer":          ("secret",   "bronze", ()),
    "analyst":           ("secret",   "silver", ()),
    "rewind":            ("secret",   "bronze", ()),
    "same_mistake":      ("secret",   "bronze", ()),
    "nemesis":           ("secret",   "gold",   ()),
    "quitter_not":       ("secret",   "silver", ()),
    "sleepy_brain":      ("secret",   "bronze", ()),
    "regular":           ("secret",   "silver", ()),
    "habit_cat":         ("secret",   "gold",   ()),
    "first_anniversary": ("secret",   "sakura", ()),
    "trickster_cat":     ("combo",    "sakura", ("zero_hero", "phoenix_quiz", "annoyed_cat")),
    "night_king":        ("combo",    "sakura", ("midnight_cat", "night_mode", "sleepy_brain")),
    "lucky_charm":       ("combo",    "sakura", ("lucky_seven", "cat_day", "friday_13")),
    # the top one
    "maneki_legend":     ("legend",   "sakura", ()),
}
# ── Level path ──
# Every level has four medals; three of them open the next level (userdb.levels):
#   <lv>_words     know 30% of the level's words (latest answer right)
#   <lv>_ace       80% or more in 3 quizzes of 10+ questions at the level
#   <lv>_allround  70% or more at the level in 3 different quiz types (10+ questions)
#   grad_<lv>      90% or more in a 20-question quiz at the level
PATH_LEVELS = ("n5", "n4", "n3", "n2", "n1")
for _lv in PATH_LEVELS:
    BADGES[f"{_lv}_words"] = ("path", "bronze", ())
    BADGES[f"{_lv}_ace"] = ("path", "silver", ())
    BADGES[f"{_lv}_allround"] = ("path", "silver", ())
PATH = {lv: [f"{lv}_words", f"{lv}_ace", f"{lv}_allround", f"grad_{lv}"] for lv in PATH_LEVELS}
PATH_WORDS, PATH_ACE, PATH_MODES = 30, 3, 3      # % of words; quizzes at 80%; quiz types at 70%
PATH_NEED = 3                                    # medals of a level that open the next one
COMBOS = [b for b, (fam, _, _) in BADGES.items() if fam == "combo"]
# points that differ from the tier: combos are worth more; joke badges give none
POINTS = {**{b: 600 for b in COMBOS}, "maneki_legend": 4000,
          **{b: 0 for b in ("zero_hero", "sleepy_brain", "night_marathon", "butterfingers", "same_mistake")}}
WORD_LEVELS = (100, 500, 1000, 5000)       # Word Collector levels
IRON_LEVELS = (100, 200)                  # Iron Paws levels (days with no Nap Day or rescue)
RANKS = [(0, "kitten"), (3, "street_cat"), (10, "house_cat"), (20, "ninja"), (35, "shogun")]
FOOD = {"Food", "Eating", "Café", "Restaurant 1", "Restaurant 2", "Shops & Restaurants"}
TRAVEL = {"Travel", "Sightseeing", "Train Station", "Transport & Roads", "Cities", "Mountains & Sea", "Around Town"}
SEASONAL = ["new_year_cat", "sakura_season", "summer_festival", "tsukimi_cat", "weekend_warrior", "jlpt_day"]
TSUKIMI = {date(2026, 9, 25), date(2027, 9, 15), date(2028, 10, 3), date(2029, 9, 22), date(2030, 9, 12),
           date(2031, 10, 1), date(2032, 9, 19)}       # the harvest moon (中秋の名月)
APP_BIRTHDAY = (4, 30)                                # the app's first day, 2026-04-30
SCREENS = {"home", "learn", "quiz", "words", "me"}      # the five tabs (Explorer)
TRIAL = dict(level="N1", total=100, secs=5, pct=95)   # Maneki Legend's Final Trial
PHOENIX_LEVELS = (1, 3, 10, 25)        # rescues for each level of Phoenix Cat

STREAK_GOALS = {"warm_paws": 3, "one_week": 7, "monthly_master": 30, "hundred_days": 100, "year_cat": 365}
LEVEL_SIZE = {lv: sum(1 for w in userdb.vocab.WORDS if w["level"] == lv) for lv in userdb.vocab.LEVELS}
QUIZ_MIN = 10                          # questions a quiz needs to count for badges and rescues
FLASH = 5                              # seconds per question in Flash Mode
MAX_NAPS = 2

# Rescue challenge for one missed day, harder for longer streaks
RESCUES = {
    #          quizzes  max seconds  min %  different modes  reviews cleared  paw cost
    "quick":   dict(need=1, secs=10, pct=80, modes=False, reviews=False, cost=120),
    "flash":   dict(need=2, secs=5,  pct=80, modes=False, reviews=False, cost=240),
    "triple":  dict(need=3, secs=10, pct=80, modes=True,  reviews=False, cost=400),
    "dragon":  dict(need=3, secs=5,  pct=85, modes=False, reviews=True,  cost=600),
}
MODE_BITS = {"meaning": 1, "reverse": 2, "reading": 4, "cloze": 8}
RESCUE_EVERY = 7                       # days between rescues

# Paw points for a finished quiz. 75% earns the base unit (16); every 5% more adds one unit.
# Quiz length and the timer then scale it in quarters, so the result is always a whole number.
QUIZ_PAW_UNIT, QUIZ_PAW_FROM = 16, 75
LENGTH_QUARTERS = ((20, 5), (10, 4), (0, 2))                 # 20+ questions ×1¼, 10 ×1, 5 ×½
SPEED_QUARTERS = ((5, 5), (10, 4), (15, 3), (20, 2))         # 5 s ×1¼, 10 s ×1, 15 s ×¾, 20 s ×½; no timer ×¼


def quiz_paw(pct: int, total: int, secs: int) -> dict | None:
    """Paw points for a quiz: {"points", "base", "length", "speed"} (bonuses as whole +/- points), or None."""
    if not total or pct < QUIZ_PAW_FROM:
        return None
    base = QUIZ_PAW_UNIT * (1 + (min(int(pct), 100) - QUIZ_PAW_FROM) // 5)
    lq = next(q for n, q in LENGTH_QUARTERS if total >= n)
    sq = next((q for s, q in SPEED_QUARTERS if 0 < secs <= s), 1)
    after_len = base * lq // 4                                # base is a multiple of 16: both steps stay whole
    points = after_len * sq // 4
    return {"points": points, "base": base, "length": after_len - base, "speed": points - after_len}


def rescue_tier(streak_len: int) -> str | None:
    if streak_len < 2:
        return None
    return "quick" if streak_len < 7 else "flash" if streak_len < 30 else "triple" if streak_len < 100 else "dragon"


# ── Small helpers ──────────────────────────────────────────────────────────────
_counters = userdb.counters
PAW_SUM = "SELECT COALESCE(SUM(delta),0) FROM paw_ledger WHERE user_id=?"


def _set(c, uid, key, value):
    c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,?)
                 ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value""", (uid, key, int(value)))


def _add(c, uid, key, n=1):
    c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,?)
                 ON CONFLICT(user_id, key) DO UPDATE SET value=counters.value+excluded.value""", (uid, key, int(n)))


def quizzes_today(uid: int, user: dict) -> int:
    with conn() as c:
        return _counters(c, uid).get(f"quizday:{userdb.today(user).isoformat()}", 0)


def _once(c, uid, key) -> bool:
    """True the first time this key is seen for the user, False after (even across parallel requests)."""
    return c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,1)
                        ON CONFLICT(user_id, key) DO NOTHING RETURNING key""", (uid, "once:" + key)).fetchone() is not None


def _paw(c, uid, ref, delta) -> bool:
    return c.execute("""INSERT INTO paw_ledger(user_id, ref, delta, ts) VALUES (?,?,?,?)
                        ON CONFLICT(user_id, ref) DO NOTHING RETURNING ref""",
                     (uid, ref, int(delta), time.time())).fetchone() is not None


def paw_balance(c, uid) -> int:
    return int(c.execute(PAW_SUM, (uid,)).fetchone()[0])


def _owned(c, uid) -> dict:
    return {r[0]: {"level": r[1], "at": r[2]} for r in c.execute(userdb.BADGES, (uid,))}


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
    _paw(c, uid, f"badge:{bid}:{level}", POINTS.get(bid, TIERS[BADGES[bid][1]]))
    new.append({"id": bid, "level": level})


def has(owned, need: str) -> bool:
    """need is a badge id, or "id:level" for a level of a levelled badge."""
    bid, _, lv = need.partition(":")
    return owned.get(bid, {}).get("level", 0) >= int(lv or 1)


def needs_met(owned, bid) -> bool:
    return all(has(owned, n) for n in BADGES[bid][2])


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
        return self.c.execute(f"SELECT COUNT(*) FROM cards WHERE user_id=? AND ivl>=? AND {userdb.WORD_CARDS}",
                              (self.uid, userdb.MASTERED_DAYS)).fetchone()[0]

    @cached_property
    def met_ids(self):
        """Every word you've answered, in a quiz or a review."""
        return {r[0] for r in self.c.execute(
            f"SELECT DISTINCT word_id FROM reviews WHERE user_id=? AND {userdb.WORD_ANSWERS}", (self.uid,))}

    @cached_property
    def level_known(self):
        """Words per level whose latest answer (quiz or review) was right."""
        return userdb.known_per_level(self.c, self.uid)

    def n(self, key):
        return int(self.counters.get(key, 0))

    def refresh(self):
        for k in ("counters", "_days", "streak", "pure_best", "known", "met_ids", "level_known"):
            self.__dict__.pop(k, None)


# ── Rules ──────────────────────────────────────────────────────────────────────
# Each group runs when something it looks at may have changed. Order matters:
# a badge comes before the badges that need it.
def _streak_rules(f: Facts, new: list):
    c, uid, owned = f.c, f.uid, f.owned
    best = f.streak["best"]
    for lv, goal in enumerate(IRON_LEVELS, 1):
        if f.pure_best >= goal:
            _award(c, uid, owned, "iron_paws", new, level=lv)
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
    _paw(c, uid, f"day:{day}", 4)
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
    _calendar_rules(f)
    _words_rules(f, new)
    _wave_rules(f, new)
    _quiz_rules(f, new)              # combos and graduates can unlock these (and back)
    _wave_rules(f, new)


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
        out["due"] = _left_today(f)[0]
    return out


def _left_today(f: Facts) -> tuple[int, int]:
    """(reviews left of today's share, new words a day at today's pace)"""
    import deck                                  # it needs the sections, and they need this module
    return deck.left_today(f.c, f.uid, f.user, f.today)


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


# ── Waves 3 and 4 ──────────────────────────────────────────────────────────────
import vocab as _vocab

_TOPICS = None


def topics() -> dict:
    """(level, topic number) → (topic name, word ids)."""
    global _TOPICS
    if _TOPICS is None:
        t = {}
        for w in _vocab.BY_ID.values():
            if w.get("topic_no") is None:
                continue
            k = (w["level"], int(w["topic_no"]))
            t.setdefault(k, [w.get("topic_en") or "", []])[1].append(w["id"])
        _TOPICS = t
    return _TOPICS


def _set_once(f: Facts, key, value=1):
    """Set a counter if it isn't already at least `value` (no write when nothing changes)."""
    if f.n(key) < value:
        _set(f.c, f.uid, key, value)
        f.counters[key] = value


def _bump(f: Facts, key, n=1):
    cur = f.n(key)                     # read first: the cached counters don't include this add yet
    _add(f.c, f.uid, key, n)
    f.counters[key] = cur + n


def jlpt_days(year: int) -> set:
    """The JLPT is held on the first Sunday of July and of December."""
    out = set()
    for m in (7, 12):
        d = date(year, m, 1)
        out.add(d + timedelta(days=(6 - d.weekday()) % 7))
    return out


def _special_days(d: date) -> list:
    """The medals for studying on this day"""
    md = (d.month, d.day)
    return [key for key, hit in (
        ("new_year_cat", md == (1, 1)), ("cat_day", md == (2, 22)), ("birthday_cat", md == APP_BIRTHDAY),
        ("summer_festival", d.month == 8 and 13 <= d.day <= 16), ("tsukimi_cat", d in TSUKIMI),
        ("friday_13", d.day == 13 and d.weekday() == 4),
        ("jlpt_day", d.month in (7, 12) and d.day <= 7 and d in jlpt_days(d.year))) if hit]


def _hour(user) -> int:
    try:
        return int(userdb.now_hhmm(user)[:2])
    except Exception:
        return 12


def _study_moment(f: Facts):
    """Something was studied just now: time-of-day, special days and habits."""
    t, h, day = f.today, _hour(f.user), f.today.isoformat()
    if not f.n("first_step"):
        _set_once(f, "first_step")
    if h >= 23:
        _set_once(f, "night_owl")
    if 4 <= h < 7:
        _set_once(f, "early_bird")
    if h < 4 and _once(f.c, f.uid, f"nm:{day}"):
        _bump(f, "nm_days")
    if h == 12 and _once(f.c, f.uid, f"lunch:{day}"):
        _bump(f, "lunch_days")
    if _once(f.c, f.uid, f"habit:{day}"):            # the first study of the day
        same = f.n("habit_hour") == h and f.n("habit_last") == t.toordinal() - 1
        _set(f.c, f.uid, "habit_run", f.n("habit_run") + 1 if same else 1)
        _set(f.c, f.uid, "habit_hour", h)
        _set(f.c, f.uid, "habit_last", t.toordinal())
        f.refresh()
    for key in _special_days(t):
        _set_once(f, key)


def _word_studied(f: Facts, word_id: str, correct: bool):
    """Topics explored and mastered (every word of a topic answered right at least once)."""
    w = _vocab.BY_ID.get(word_id)
    if not w or w.get("topic_no") is None:
        return
    k = (w["level"], int(w["topic_no"]))
    if _once(f.c, f.uid, f"topic:{k[0]}:{k[1]}"):
        _bump(f, "topics_n")
    if not correct or f.n(f"once:tm:{k[0]}:{k[1]}"):
        return
    name, ids = topics()[k]
    marks = ",".join("?" * len(ids))
    right = f.c.execute(f"SELECT COUNT(DISTINCT word_id) FROM reviews WHERE user_id=? AND correct=1 AND word_id IN ({marks})",
                        (f.uid, *ids)).fetchone()[0]
    if right >= len(ids) and _once(f.c, f.uid, f"tm:{k[0]}:{k[1]}"):
        _bump(f, "tmastered")
        if name in FOOD:
            _bump(f, "tm_food")
        if name in TRAVEL:
            _bump(f, "tm_travel")


# counter → (badge, goal) for badges that are just "reach this count"
SIMPLE = [
    ("flash100", "calm_under_fire", 1), ("kanji80", "kanji_hunter", 1), ("topics_n", "topic_explorer", 10),
    ("tmastered", "topic_master", 1), ("tm_food", "foodie_cat", 3), ("tm_travel", "traveller_cat", 3),
    ("examples", "curious_cat", 100), ("countdown", "countdown_cat", 1), ("exam_ready", "exam_ready", 1),
    ("first_step", "first_step", 1), ("night_owl", "night_owl", 1), ("early_bird", "early_bird", 1),
    ("new_year_cat", "new_year_cat", 1), ("sakura_season", "sakura_season", 1), ("summer_festival", "summer_festival", 1),
    ("tsukimi_cat", "tsukimi_cat", 1), ("weekend_warrior", "weekend_warrior", 1), ("jlpt_day", "jlpt_day", 1),
    ("butterfingers", "butterfingers", 1), ("lucky_cat", "lucky_cat", 1), ("tracks", "dj_cat", 24),
    ("nm_days", "night_marathon", 5), ("comeback_kid", "comeback_kid", 1), ("midnight_cat", "midnight_cat", 1),
    ("lunch_days", "lunch_break", 5), ("friday_13", "friday_13", 1), ("cat_day", "cat_day", 1),
    ("birthday_cat", "birthday_cat", 1), ("lucky7", "lucky_seven", 7), ("same_again", "same_again", 1),
    ("zero_hero", "zero_hero", 1), ("phoenix_quiz", "phoenix_quiz", 1), ("photo_finish", "photo_finish", 1),
    ("lightning_paws", "lightning_paws", 1), ("overthinker", "overthinker", 1), ("hat_trick", "hat_trick", 1),
    ("marathon_cat", "marathon_cat", 1), ("gifs", "cat_lover", 50), ("gifs", "crazy_cat_lover", 200),
    ("silent", "silent_study", 20), ("panic_tracks", "panic_lover", 6), ("cat_taps", "pet_the_cat", 10),
    ("cat_taps", "annoyed_cat", 50), ("searches", "detective", 50), ("dark_days", "night_mode", 7),
    ("explorer", "explorer", 1), ("analysis", "analyst", 30), ("chart_taps", "rewind", 10),
    ("same_mistake", "same_mistake", 1), ("nemesis", "nemesis", 1), ("quitter_not", "quitter_not", 1),
    ("sleepy_brain", "sleepy_brain", 1), ("opens", "regular", 100), ("habit_run", "habit_cat", 7),
    ("anniversary", "first_anniversary", 1),
]
GOAL = {b: (k, g) for k, b, g in SIMPLE}


def _wave_rules(f: Facts, new: list):
    c, uid, owned = f.c, f.uid, f.owned
    for lv in PATH_LEVELS:
        if f.n(f"grad_{lv}"):
            _award(c, uid, owned, f"grad_{lv}", new)
        if f.n(f"ace:{lv}") >= PATH_ACE:
            _award(c, uid, owned, f"{lv}_ace", new)
        if bin(f.n(f"modes70:{lv}")).count("1") >= PATH_MODES:
            _award(c, uid, owned, f"{lv}_allround", new)
        k, total = f.level_known.get(lv.upper(), 0), LEVEL_SIZE[lv.upper()]
        if total and k * 100 >= total * PATH_WORDS:
            _award(c, uid, owned, f"{lv}_words", new)
    if f.n("modes80") & 15 == 15:
        _award(c, uid, owned, "four_seasons", new)
    if f.user.get("exam_date"):
        _award(c, uid, owned, "goal_setter", new)
    for key, bid, goal in SIMPLE:
        if f.n(key) >= goal and needs_met(owned, bid):
            _award(c, uid, owned, bid, new)
    _combo_rules(f, new)


def _combo_rules(f: Facts, new: list):
    c, uid, owned = f.c, f.uid, f.owned
    for bid in COMBOS:                       # scholar_cat comes before sensei_cat in BADGES
        if bid == "festival_cat":
            if any(int(v) >= 4 for k, v in f.counters.items() if k.startswith("seasonal:")):
                _award(c, uid, owned, bid, new)
        elif needs_met(owned, bid):
            _award(c, uid, owned, bid, new)


def seasons_of(days: set, jlpt_opened: set = frozenset()) -> dict:
    """{year: the season medals whose condition that year's study days meet}. jlpt_opened: years the app was
    opened on an exam day (that medal needs no study)"""
    out = {}
    def add(year, key):
        out.setdefault(year, set()).add(key)
    for y in jlpt_opened:
        add(y, "jlpt_day")
    for d in days:
        for key in _special_days(d):
            if key in SEASONAL:
                add(d.year, key)
    for y in {d.year for d in days}:
        if any(all(date(y, 4, s0 + i) in days for i in range(7)) for s0 in range(1, 9)):
            add(y, "sakura_season")
    for d in days:                                   # d: the Sunday that ends four weekends in a row
        if d.weekday() == 6 and all({d - timedelta(days=7 * i), d - timedelta(days=7 * i + 1)} <= days for i in range(4)):
            add(d.year, "weekend_warrior")
    return out


def _calendar_rules(f: Facts):
    """Patterns over your study days: special days, seasons, Countdown Cat."""
    days = set(f._days[0])
    # days of any study, lessons too: the special days, and the seasons of each year. A season counts every year
    # it comes round (its medal is earned once), so Festival Cat stays within reach whenever someone started
    for d in days:
        for key in _special_days(d):
            _set_once(f, key)
    for y, seasons in seasons_of(days, {int(k[9:]) for k in f.counters if k.startswith("jlptopen:")}).items():
        for key in seasons:
            _set_once(f, key)
        _set_once(f, f"seasonal:{y}", len(seasons))
    exam = f.user.get("exam_date")
    if exam and not f.n("countdown"):
        e = date.fromisoformat(exam)
        if f.today >= e and all(e - timedelta(days=k) in days for k in range(1, 31)):
            _set_once(f, "countdown")


def _words_rules(f: Facts, new: list):
    """Word Collector levels and Exam Ready (every word of your level met)."""
    met = f.met_ids
    for lv, goal in enumerate(WORD_LEVELS, 1):
        if len(met) >= goal:
            _award(f.c, f.uid, f.owned, "word_collector", new, level=lv)
    level = f.user.get("level")
    if level and not f.n("exam_ready"):
        ids = [w["id"] for w in _vocab.filter_words(level)]
        if ids and all(i in met for i in ids):
            _set_once(f, "exam_ready")


def rank(owned: dict) -> dict:
    if "maneki_legend" in owned:
        return {"id": "legend", "count": len(owned), "next": None}
    n = len(owned)
    cur = [r for t, r in RANKS if n >= t][-1]
    nxt = next(((t, r) for t, r in RANKS if t > n), None)
    return {"id": cur, "count": n, "next": {"id": nxt[1], "at": nxt[0]} if nxt else None}


def trial_state(f: Facts) -> dict:
    """Maneki Legend's Final Trial: open once you own its badges; one try a month."""
    need = ["lightning_cheetah", "unbroken_thread", "year_cat", "grad_n1", "iron_paws:2", *COMBOS]
    missing = [n for n in need if not has(f.owned, n)]
    month = f.today.year * 100 + f.today.month
    return {"ready": not missing, "missing": missing, "need": len(need), "tried_this_month": f.n("trial_month") == month,
            "won": "maneki_legend" in f.owned, **TRIAL}


def start_trial(uid: int) -> dict:
    with conn() as c:
        f = Facts(c, uid)
        st = trial_state(f)
        if st["won"]:
            raise ValueError("You already are a Maneki Legend.")
        if not st["ready"]:
            raise ValueError("The Final Trial opens once you own all the badges it needs.")
        if st["tried_this_month"]:
            raise ValueError("One try a month: the Final Trial opens again next month.")
        _set(c, uid, "trial_month", f.today.year * 100 + f.today.month)
        return st


def on_event(uid: int, name: str, value: str = "", tier: int = 0) -> dict:
    """Things only the app sees: cat GIFs, music tracks, taps, screens, dark mode…"""
    import hashlib
    with conn() as c:
        f = Facts(c, uid)
        day = f.today.isoformat()
        value = (value or "")[:200]
        if name == "gif" and value and _once(c, uid, "gif:" + hashlib.sha1(value.encode()).hexdigest()[:12]):
            _bump(f, "gifs")
        elif name == "track" and value and _once(c, uid, "track:" + value[:60]):
            _bump(f, "tracks")
            if int(tier) == 4:
                _bump(f, "panic_tracks")
        elif name == "silent_quiz":
            _bump(f, "silent")
        elif name == "cat_tap":
            _bump(f, "cat_taps", max(1, min(10, int(value or 1) if str(value).isdigit() else 1)))
        elif name == "dark" and _once(c, uid, f"dark:{day}"):
            _bump(f, "dark_days")
        elif name == "screen" and value in SCREENS and _once(c, uid, f"scr:{day}:{value}"):
            _bump(f, f"scr:{day}")
            if f.n(f"scr:{day}") >= len(SCREENS):
                _set_once(f, "explorer")
        elif name == "analysis":
            _bump(f, "analysis")
        elif name == "chart_tap":
            _bump(f, "chart_taps")
        elif name == "example":
            _bump(f, "examples")
        elif name == "explain":                        # Detective: answers looked into in the results
            _bump(f, "searches")
        else:
            return {"new_badges": []}
        new = []
        _wave_rules(f, new)
        return {"new_badges": new}


def on_search(uid: int):
    with conn() as c:
        _add(c, uid, "searches", 1)


# ── Events from the app ────────────────────────────────────────────────────────
OPEN_GAP = 600           # seconds without a word from the app before it counts as opened again (Regular)


def _new_visit(last: int) -> bool:
    return time.time() - last >= OPEN_GAP


def on_open(uid: int, user: dict = None, visit: bool = True) -> dict:
    """App opened (/me): settle a missed day, check every badge once a day. visit: False when a screen only asks again."""
    with conn() as c:
        f = Facts(c, uid, user)
        events = settle(f)
        new = []
        if visit and _new_visit(f.n("opened_at")):
            f.counters["opens"] = f.n("opens") + 1    # written by opened(), at the end of the request
        t = f.today
        if t in jlpt_days(t.year):
            _set_once(f, "jlpt_day")
            _set_once(f, f"jlptopen:{t.year}")          # for Festival Cat
        elif f.user.get("exam_date") == t.isoformat():
            _set_once(f, "jlpt_day")
        created = f.user.get("created_at") or 0
        if created and time.time() - created >= 365 * 86400:
            _set_once(f, "anniversary")
        # every badge once a day, and again once you've studied that day
        full = f"full:{t.isoformat()}:{int(f.streak['studied_today'])}"
        if not f.n("once:" + full) and _once(c, uid, full):
            check_all(f, new)
        else:
            _wave_rules(f, new)
        return {**events, "new_badges": new, **summary(f), "rank": rank(f.owned)["id"]}


def opened(uid: int):
    """Count this visit (the app asks /me again after a quiz or a lesson: that's still the same one).
    Apart from on_open and last, because a write makes the request read the counters again."""
    with conn() as c:
        if _new_visit(_counters(c, uid).get("opened_at", 0)):
            _add(c, uid, "opens")
        _set(c, uid, "opened_at", time.time())


def on_lesson(uid: int) -> list:
    """A lesson, or a quiz outside the word quizzes, was finished (kana, kanji, grammar): the hour and the day
    count for the medals, like after a flashcard. Returns new medals."""
    with conn() as c:
        f, new = Facts(c, uid), []
        if _once(c, uid, f"moment:{f.today.isoformat()}:{_hour(f.user)}"):
            _study_moment(f)
            _wave_rules(f, new)
        return new


def rescue_status_for(uid: int):
    with conn() as c:
        return rescue_status(Facts(c, uid))


def paw_of(uid: int) -> int:
    with conn() as c:
        return paw_balance(c, uid)


def spend_paw(uid: int, cost: int, what: str) -> int:
    """Take paw points (ValueError if there aren't enough); returns the new balance."""
    with conn() as c:
        if paw_balance(c, uid) < cost:
            raise ValueError("not enough")
        _paw(c, uid, f"{what}:{time.time():.6f}", -cost)
        return paw_balance(c, uid)


def summary(f: Facts) -> dict:
    return {"paw": paw_balance(f.c, f.uid), "naps": f.n("naps"), "rescue": rescue_status(f)}


def on_answer(uid: int, q: dict, ok: bool, word_id: str, ms: int = 0, timed_out: bool = False, met: bool = True):
    """Every quiz answer. Only counts things here: badges are given when the quiz
    ends, so nothing pops up in the middle of a quiz."""
    with conn() as c:
        f = Facts(c, uid)
        limit = int(q.get("time_limit") or 0) * 1000
        w = _vocab.BY_ID.get(word_id) or {}
        prior_wrong = int(q.get("wrong", {}).get(word_id, 0))
        if not q.get("_moment"):                       # once per quiz is enough for time-of-day
            q["_moment"] = 1
            _study_moment(f)
        _word_studied(f, word_id, ok)
        # Butterfingers: three easy N5 words wrong in a row (words met before: a beginner's guesses don't count)
        q["n5_wrong"] = q.get("n5_wrong", 0) + 1 if (not ok and met and w.get("level") == "N5") else 0
        if q["n5_wrong"] >= 3:
            _set_once(f, "butterfingers")
        if ok and limit and ms >= limit - 500:
            _set_once(f, "lucky_cat")
        if ok and not timed_out and 0 < ms < 500:
            _set_once(f, "lightning_paws")
        if ok and limit in (20000, 30000) and ms >= limit - 1000:
            _set_once(f, "overthinker")
        if not ok and prior_wrong + 1 >= 5:
            _set_once(f, "same_mistake")
        if ok and prior_wrong >= 10:
            _set_once(f, "nemesis")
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


def on_quiz_stop(uid: int, answered: int):
    if answered:
        with conn() as c:
            _add(c, uid, "stops", 1)


def on_quiz_end(uid: int, s: dict, mode: str, q: dict = None) -> list:
    """A quiz finished: accuracy and speed badges, paw points for the score, rescue progress."""
    with conn() as c:
        f = Facts(c, uid)
        new = []
        if s["total"]:
            _add(c, uid, f"quizday:{f.today.isoformat()}")      # Home's "today" steps
        if s["total"] >= QUIZ_MIN:
            pct, avg = s["pct"], s.get("avg_ms")
            flash = 0 < s["time_limit"] <= FLASH
            if pct >= 80:
                _add(c, uid, "q80")
            if pct == 100:
                _add(c, uid, "q100")
            if flash and pct >= 80:
                _add(c, uid, "flash80")
            if flash and pct >= 90 and avg is not None and avg < 3000:
                _add(c, uid, "flash90")
            if flash and pct == 100 and avg is not None and avg < 2000:
                _add(c, uid, "flash_gold")
            # rescue challenge
            st = rescue_status(f)
            if st and 0 < s["time_limit"] <= st["time_limit"] and pct >= st["min_pct"]:
                bit = MODE_BITS.get(mode, 0)
                if not st["different_modes"] or not f.n("rescue_modes") & bit:
                    _add(c, uid, "rescue_done")
                    if bit:
                        _set(c, uid, "rescue_modes", f.n("rescue_modes") | bit)
        paw = quiz_paw(s["pct"], s["total"], s.get("time_limit") or 0)
        if paw and paw["points"]:
            _paw(c, uid, f"quiz:{time.time():.6f}", paw["points"])
        f.refresh()
        _quiz_end_waves(f, s, mode, q or {})
        _quiz_rules(f, new)
        _streak_rules(f, new)
        _daily(f, new)
        _try_complete(f, new)
        _calendar_rules(f)
        _wave_rules(f, new)
        if (q or {}).get("trial") and s["total"] >= TRIAL["total"] and s["pct"] >= TRIAL["pct"]:
            _award(c, uid, f.owned, "maneki_legend", new)
        return {"new_badges": new, "quiz_paw": paw, **summary(f)}


def _quiz_end_waves(f: Facts, s: dict, mode: str, q: dict):
    """Waves 3 and 4: what a finished quiz counts towards."""
    total, right, pct, limit = s["total"], s["correct"], s["pct"], int(s.get("time_limit") or 0)
    hist = s.get("history") or []
    level = q.get("level")
    day, h = f.today.isoformat(), _hour(f.user)
    if total >= 20 and pct >= 90 and level in ("N5", "N4", "N3", "N2", "N1"):
        _set_once(f, f"grad_{level.lower()}")
    plv = (q.get("path_level") or "").lower()          # the level of the words (also a topic quiz)
    if plv in PATH_LEVELS and total >= QUIZ_MIN:
        if pct >= 80:
            _bump(f, f"ace:{plv}")
        if pct >= 70 and MODE_BITS.get(mode):
            _set_once(f, f"modes70:{plv}", f.n(f"modes70:{plv}") | MODE_BITS[mode])
    if total >= QUIZ_MIN:
        if 0 < limit <= FLASH and pct == 100:
            _set_once(f, "flash100")
        if pct >= 80 and MODE_BITS.get(mode):
            _set_once(f, "modes80", f.n("modes80") | MODE_BITS[mode])
        if pct >= 80 and mode == "reading" and plv in ("n3", "n2", "n1"):       # a topic of the level counts too
            _set_once(f, "kanji80")
        half = total // 2
        if sum(1 for x in hist[:half] if x.get("correct")) <= 2 and all(x.get("correct") for x in hist[total - half:]):
            _set_once(f, "comeback_kid")
        if pct == 100:
            _bump(f, f"h3:{day}")
            if f.n(f"h3:{day}") >= 3:
                _set_once(f, "hat_trick")
    if total >= 5:
        if limit and right == total and all(x.get("ms", 0) >= limit * 1000 - 1000 for x in hist):
            _set_once(f, "photo_finish")
        if right == 0:
            _set_once(f, "zero_hero")
        if pct == 100 and f.n("last_total") >= 5 and f.n("last_pct") == 0:
            _set_once(f, "phoenix_quiz")
        if 1 <= h < 5 and pct < 50:
            _set_once(f, "sleepy_brain")
        score = right * 1000 + total
        run = f.n("same_run") + 1 if f.n("last_score") == score else 1
        _set(f.c, f.uid, "same_run", run)
        _set(f.c, f.uid, "last_score", score)
        if run >= 5:
            _set_once(f, "same_again")
        _set(f.c, f.uid, "last_pct", pct)
        _set(f.c, f.uid, "last_total", total)
    if total == 10 and right == 7:
        _bump(f, "lucky7")
    if total >= 20 and f.n("stops") >= 3:
        _set_once(f, "quitter_not")
    if userdb.now_hhmm(f.user) == "00:00":
        _set_once(f, "midnight_cat")
    today = f.c.execute("SELECT COALESCE(reviews,0) FROM activity WHERE user_id=? AND day=?", (f.uid, day)).fetchone()
    if today and today[0] >= 500:
        _set_once(f, "marathon_cat")
    f.refresh()


def on_grade(uid: int, user: dict, g: int, old_card: dict | None, new_interval: float, word_id: str = "") -> dict:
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
            due, pace = _left_today(f)
            if (new_today[0] if new_today else 0) >= pace and due == 0 \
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
        if _once(c, uid, f"moment:{day.isoformat()}:{_hour(f.user)}"):
            _study_moment(f)
        _word_studied(f, word_id, g > 0)
        if _once(c, uid, f"streakday:{day.isoformat()}"):
            _streak_rules(f, new)
            _quiz_rules(f, new)
            _daily(f, new)
            _calendar_rules(f)
        _wave_rules(f, new)
        _try_complete(f, new)
        return {"new_badges": new}


def _exam_ready(f: Facts) -> dict:
    """How many words of your level you've met, once a level is chosen"""
    level = f.user.get("level")
    if level not in LEVEL_SIZE or f.n("exam_ready"):
        return {}
    return {"exam_ready": (sum(1 for w in _vocab.filter_words(level) if w["id"] in f.met_ids), LEVEL_SIZE[level])}


def badges(uid: int) -> dict:
    """Everything for the Badges shelf: what you own and how close you are to the rest."""
    with conn() as c:
        f = Facts(c, uid)
        settle(f)
        new = []
        check_all(f, new)
        n, best = f.n, f.streak["best"]
        prog = {bid: (best, g) for bid, g in STREAK_GOALS.items()}
        iron_lv = f.owned.get("iron_paws", {}).get("level", 0)
        prog.update({
            "iron_paws": (f.pure_best, IRON_LEVELS[min(iron_lv, len(IRON_LEVELS) - 1)]),
            "sharp_whiskers": (n("q80"), 1), "perfect_pounce": (n("q100"), 1), "clean_paws": (n("q100"), 5),
            "unbroken_thread": (n("best_run"), 50), "comeback_cat": (n("comeback"), 20),
            "quick_kitten": (n("flash80"), 1), "cheetah_cub": (n("flash90"), 1),
            "cheetah": (n("flash_gold"), 1), "lightning_cheetah": (n("flash_gold"), 10),
            "inbox_zero": (n("inbox_days"), 1), "clean_week": (n("inbox_best"), 7),
            "long_memory": (f.known, 100), "elephant_cat": (f.known, 1000), "old_friend": (n("old_friend"), 1),
            "phoenix_cat": (n("rescues_played"), next((g for g in PHOENIX_LEVELS if g > n("rescues_played")), PHOENIX_LEVELS[-1])),
            "dragon_cat": (n("dragon_played"), 1),
            # a rescued streak growing past the longest one (nothing to show before a rescue)
            "never_give_up": (f.streak["current"], n("never_give_up_after") + 1) if n("never_give_up_after") else (0, 1),
            "four_seasons": (bin(n("modes80") & 15).count("1"), 4),
            "word_collector": (len(f.met_ids), next((g for g in WORD_LEVELS if g > len(f.met_ids)), WORD_LEVELS[-1])),
            **{bid: (n(k), g) for bid, (k, g) in GOAL.items()},
            **_exam_ready(f),
            **{f"{lv}_words": (f.level_known.get(lv.upper(), 0), -(-LEVEL_SIZE[lv.upper()] * PATH_WORDS // 100))
               for lv in PATH_LEVELS},
            **{f"{lv}_ace": (n(f"ace:{lv}"), PATH_ACE) for lv in PATH_LEVELS},
            **{f"{lv}_allround": (bin(n(f"modes70:{lv}")).count("1"), PATH_MODES) for lv in PATH_LEVELS},
            **{f"grad_{lv}": (n(f"grad_{lv}"), 1) for lv in PATH_LEVELS},
        })
        for bid in COMBOS:
            if bid == "festival_cat":
                prog[bid] = (max([int(v) for k, v in f.counters.items() if k.startswith("seasonal:")] or [0]), 4)
            else:
                prog[bid] = (sum(1 for x in BADGES[bid][2] if has(f.owned, x)), len(BADGES[bid][2]))
        # secret badges, and the combos built from them, stay out of the list
        # (and the count) until the user earns them
        def visible(bid, fam, needs):
            if fam == "secret" or any(BADGES[n.split(":")[0]][0] == "secret" for n in needs):
                return bid in f.owned
            return True
        shown = {bid: b for bid, b in BADGES.items() if visible(bid, b[0], b[2])}
        return {
            "owned": f.owned,
            "catalog": {bid: {"family": fam, "tier": tier, "needs": list(needs), "secret": fam == "secret",
                              "points": POINTS.get(bid, TIERS[tier])}
                        for bid, (fam, tier, needs) in shown.items()},
            "progress": {bid: {"value": min(v, g), "goal": g} for bid, (v, g) in prog.items() if bid in shown},
            "phoenix_levels": PHOENIX_LEVELS, "word_levels": WORD_LEVELS,
            "rank": rank(f.owned), "trial": trial_state(f),
            "streak": f.streak, "new_badges": new, **summary(f),
        }
