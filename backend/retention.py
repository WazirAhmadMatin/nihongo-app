"""Retention analysis for the owner: who stays, who leaves, and what the stayers did first.

Two layers, so the dashboard and the offline notebook (analysis/) compute the same numbers:
  dataset()  reads the database once and returns one pseudonymous row per user
             (no names, no usernames, no Telegram ids: a salted hash stands in for the id)
  analyze()  pure Python over that dataset: funnel, weekly cohorts, survival curve,
             first-days features vs. coming back, daily usage, hardest words

Definitions (days are calendar days in Tokyo time, day 0 = the day of /start):
  active day     opened the app (visits) or answered anything (activity / reviews)
  came back      active on day 1 or later; stayed d7/d30: active on day 7 / day 30 or later
                 ("unbounded" retention, so each funnel step is a subset of the one before)
  churned        no active day in the last CHURN_DAYS days; otherwise still "at risk" (censored)
Only users old enough to have reached day N count in the day-N rates.
"""
import hashlib
import math
import os
import secrets
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

# userdb and vocab are imported inside the functions that read the database, so the offline
# notebook (analysis/) can use analyze() without ever opening a database connection.

REDESIGN_DAY = os.getenv("REDESIGN_DAY", "2026-12-15")   # new look + first-run flow went live (PRs 109–111)
CHURN_DAYS = 7
FIRST_DAYS = 2              # features count if used on day 0 or day 1 (before the day-7 outcome)
MIN_TRIES = 5               # a word needs this many answers to be ranked as hard
PRIOR = 5                   # strength of the shrinkage towards the average miss rate

FEATURES = {               # key: (label, how it is found)
    "review":   "Reviewed cards",
    "quiz":     "Took an app quiz",
    "bot_quiz": "Answered a bot poll",
    "kana":     "Opened the alphabet course",
    "kanji":    "Learned a kanji",
    "deep":     "20+ answers on day 0",
    "goal":     "Picked a goal (new first run)",
    "fa":       "Uses Persian",
    "notify":   "Reminders on",
}


TZ = "Asia/Tokyo"            # same as userdb.DEFAULT_TZ


def _tz():
    return ZoneInfo(TZ)


def _today() -> date:
    return datetime.now(_tz()).date()


def _kind(k: str) -> str:
    k = k or ""
    if k.startswith("srs"):                       # srs (words), srs:kanji, srs:kana, srs:it: one review deck
        return "review"
    if k.startswith("quiz"):
        return "quiz"
    if k.startswith("bot"):
        return "bot_quiz"
    return "other"


# ── Reading the database ───────────────────────────────────────────────────────
def dataset(salt: str = None) -> dict:
    """One pseudonymous row per user plus per-word answer counts. Read-only."""
    from userdb import conn
    from vocab import BY_ID
    salt = salt or secrets.token_hex(8)
    pid = lambda uid: hashlib.sha256(f"{salt}:{uid}".encode()).hexdigest()[:10]
    tz = _tz()
    rows = {}
    with conn() as c:
        for r in c.execute("SELECT user_id, created_at, member_at, lang, notify, blocked_at FROM users"):
            if not r["created_at"]:
                continue
            rows[r["user_id"]] = {
                "join": datetime.fromtimestamp(r["created_at"], tz).date(),
                "member": bool(r["member_at"]), "fa": r["lang"] == "fa", "notify": bool(r["notify"]),
                "blocked": bool(r["blocked_at"]), "visit_days": set(), "study": set(),
                "first": Counter(),
            }
        get = rows.get
        for r in c.execute("SELECT user_id, day FROM visits"):
            u = get(r["user_id"])
            if u:
                u["visit_days"].add(date.fromisoformat(r["day"]))
        for r in c.execute("SELECT user_id, day, reviews FROM activity"):
            u = get(r["user_id"])
            if u and (r["reviews"] or 0) > 0:
                u["study"].add(date.fromisoformat(r["day"]))
        for r in c.execute("SELECT user_id, day, kind, count(*) AS n FROM reviews GROUP BY user_id, day, kind"):
            u = get(r["user_id"])
            if not u:
                continue
            d = date.fromisoformat(r["day"])
            u["study"].add(d)
            off = (d - u["join"]).days
            if 0 <= off < FIRST_DAYS:
                u["first"][_kind(r["kind"])] += r["n"]
            if off == 0:
                u["first"]["day0"] += r["n"]
        for r in c.execute("SELECT user_id, added FROM cards WHERE kind='kanji' AND added IS NOT NULL"):
            u = get(r["user_id"])
            if u:
                d = date.fromisoformat(r["added"][:10])
                if 0 <= (d - u["join"]).days < FIRST_DAYS:
                    u["first"]["kanji"] += 1
        for r in c.execute("SELECT user_id, day FROM taps WHERE name='screen' AND detail='kana'"):
            u = get(r["user_id"])
            if u and 0 <= (date.fromisoformat(r["day"]) - u["join"]).days < FIRST_DAYS:
                u["first"]["kana"] += 1
        for r in c.execute("SELECT user_id FROM counters WHERE key='goal' AND value > 0"):
            u = get(r["user_id"])
            if u:
                u["first"]["goal"] += 1
        words = [(r["word_id"], r["n"], r["ok"]) for r in c.execute(
            "SELECT word_id, count(*) AS n, sum(correct) AS ok FROM reviews GROUP BY word_id")]
        first_visit = (c.execute("SELECT min(day) FROM visits").fetchone() or [None])[0]
    users = []
    for uid, u in rows.items():
        days = sorted(x for x in {(d - u["join"]).days for d in u["visit_days"] | u["study"]} if x >= 0)
        f = u["first"]
        first = {k for k in FEATURES if f.get(k)}
        first |= {k for k in ("fa", "notify") if u[k]}
        if f["day0"] >= 20:
            first.add("deep")
        users.append({
            "id": pid(uid), "join": u["join"].isoformat(),
            "channel": u["member"] or bool(days),     # the app only opens for channel members
            # visits were only logged from `tracking_since`: before that, studying is the best sign
            "opened": bool(u["visit_days"]) or (bool(u["study"]) and (not first_visit or u["join"].isoformat() < first_visit)),
            "lesson": bool(u["study"] or f["kanji"]),
            "active": days, "blocked": u["blocked"], "first": sorted(first),
        })
    users.sort(key=lambda x: (x["join"], x["id"]))
    return {"today": _today().isoformat(), "redesign": REDESIGN_DAY, "tracking_since": first_visit,
            "users": users, "words": [w for w in words if w[0] in BY_ID]}


# ── Statistics helpers (no numpy, so the backend stays light) ─────────────────
def wilson(k: int, n: int, z: float = 1.96):
    """95% Wilson interval for a proportion k/n, as (low, high)."""
    if not n:
        return (0.0, 0.0)
    p = k / n
    d = 1 + z * z / n
    mid = (p + z * z / (2 * n)) / d
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return (max(0.0, mid - half), min(1.0, mid + half))


def two_prop_p(k1, n1, k2, n2) -> float:
    """Two-sided p-value of a two-proportion z-test (None when it can't be computed)."""
    if not n1 or not n2:
        return None
    p = (k1 + k2) / (n1 + n2)
    se = math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2))
    if se == 0:
        return None
    z = abs(k1 / n1 - k2 / n2) / se
    return math.erfc(z / math.sqrt(2))


def kaplan_meier(times_events: list) -> list:
    """[(t, event)] → [(t, S(t), at_risk)] at every event time, starting at (0, 1, n)."""
    n = len(times_events)
    out = [(0, 1.0, n)]
    if not n:
        return out
    deaths, gone = Counter(), Counter()
    for t, e in times_events:
        gone[t] += 1
        if e:
            deaths[t] += 1
    s, at_risk = 1.0, n
    for t in sorted(gone):
        if deaths[t]:
            s *= 1 - deaths[t] / at_risk
            out.append((t, s, at_risk))
        at_risk -= gone[t]
    return out


def logrank_p(a: list, b: list) -> float:
    """Two-sided log-rank test between two groups of (t, event). None if there are no events."""
    times = sorted({t for t, e in a + b if e})
    if not times:
        return None
    o_minus_e = var = 0.0
    for t in times:
        na = sum(1 for x, _ in a if x >= t)
        nb = sum(1 for x, _ in b if x >= t)
        da = sum(1 for x, e in a if x == t and e)
        db = sum(1 for x, e in b if x == t and e)
        n, d = na + nb, da + db
        if n < 2:
            continue
        o_minus_e += da - d * na / n
        var += d * (na / n) * (nb / n) * (n - d) / (n - 1)
    if var <= 0:
        return None
    chi = o_minus_e ** 2 / var
    return math.erfc(math.sqrt(chi / 2))      # chi-square, 1 degree of freedom


# ── The analysis ───────────────────────────────────────────────────────────────
def _age(u, today):
    return (today - date.fromisoformat(u["join"])).days


def _back(u, n):
    return any(x >= n for x in u["active"])


def funnel(users: list, today: date) -> list:
    steps = [("Started the bot", lambda u: True, 0), ("Joined the channel", lambda u: u["channel"], 0),
             ("Opened the app", lambda u: u["opened"], 0), ("First lesson", lambda u: u["lesson"], 0),
             ("Came back (day 1+)", lambda u: _back(u, 1), 1), ("Still here day 7+", lambda u: _back(u, 7), 7),
             ("Still here day 30+", lambda u: _back(u, 30), 30)]
    out = []
    for label, ok, need in steps:
        pool = [u for u in users if _age(u, today) >= need]
        k = sum(1 for u in pool if ok(u))
        out.append({"step": label, "users": k, "of": len(pool), "rate": k / len(pool) if pool else None,
                    "min_age": need})
    return out


def cohorts(users: list, today: date, weeks: int = 8) -> list:
    """Weekly cohorts (Monday start): share of each cohort active in week 0, 1, 2 …"""
    by = defaultdict(list)
    for u in users:
        j = date.fromisoformat(u["join"])
        by[j - timedelta(days=j.weekday())].append(u)
    out = []
    for start in sorted(by)[-weeks:]:
        grp = by[start]
        cells = []
        for w in range((today - start).days // 7 + 1):
            # each user's own week w (from their join day) must have started
            pool = [u for u in grp if _age(u, today) >= 7 * w]
            k = sum(1 for u in pool if any(7 * w <= x < 7 * w + 7 for x in u["active"]))
            cells.append({"users": k, "of": len(pool), "rate": k / len(pool) if pool else None})
        out.append({"week": start.isoformat(), "size": len(grp), "after_redesign": start.isoformat() >= _week(REDESIGN_DAY),
                    "weeks": cells})
    return out


def _week(day: str) -> str:
    d = date.fromisoformat(day)
    return (d - timedelta(days=d.weekday())).isoformat()


def lifetimes(users: list, today: date) -> list:
    """(days stayed, churned?) per user. Stayed = last active day; churned = quiet for CHURN_DAYS."""
    out = []
    for u in users:
        age = _age(u, today)
        last = max(u["active"]) if u["active"] else 0
        churned = age - last >= CHURN_DAYS
        out.append((last if churned else age, churned))
    return out


def survival(users: list, today: date, redesign: str) -> dict:
    """Kaplan–Meier for learners (did a first lesson): how many days they keep coming back."""
    users = [u for u in users if u["lesson"]]
    before = [u for u in users if u["join"] < redesign]
    after = [u for u in users if u["join"] >= redesign]
    a, b = lifetimes(before, today), lifetimes(after, today)
    curve = lambda tl: [{"day": t, "s": round(s, 4), "at_risk": n} for t, s, n in kaplan_meier(tl)]
    median = lambda c: next((p["day"] for p in c if p["s"] <= 0.5), None)
    allc = curve(a + b)
    return {"all": allc, "before": curve(a), "after": curve(b), "median_days": median(allc),
            "n": {"before": len(a), "after": len(b)},
            "churned": sum(1 for _, e in a + b if e), "logrank_p": logrank_p(a, b),
            "churn_days": CHURN_DAYS}


def features(users: list, today: date, horizon: int = 7) -> list:
    """For users old enough: day-`horizon` return rate with vs. without each first-days feature."""
    pool = [u for u in users if _age(u, today) >= horizon and u["lesson"]]
    out = []
    for key, label in FEATURES.items():
        yes = [u for u in pool if key in u["first"]]
        no = [u for u in pool if key not in u["first"]]
        k1, k2 = sum(_back(u, horizon) for u in yes), sum(_back(u, horizon) for u in no)
        r1 = k1 / len(yes) if yes else None
        r2 = k2 / len(no) if no else None
        out.append({"key": key, "label": label, "with": {"users": len(yes), "back": k1, "rate": r1, "ci": wilson(k1, len(yes))},
                    "without": {"users": len(no), "back": k2, "rate": r2, "ci": wilson(k2, len(no))},
                    "lift": (r1 - r2) if r1 is not None and r2 is not None else None,
                    "p": two_prop_p(k1, len(yes), k2, len(no))})
    out.sort(key=lambda f: -(f["lift"] if f["lift"] is not None else -9))
    return out


def usage(users: list, today: date, days: int = 30) -> list:
    active, new = Counter(), Counter()
    for u in users:
        j = date.fromisoformat(u["join"])
        new[j] += 1
        for x in u["active"]:
            active[j + timedelta(days=x)] += 1
    return [{"day": d.isoformat(), "active": active[d], "new": new[d]}
            for d in (today - timedelta(days=k) for k in range(days - 1, -1, -1))]


def hardest(words: list, top: int = 12) -> list:
    """Words missed most, shrunk towards the average miss rate so 1/1 misses don't top the list."""
    try:
        from vocab import BY_ID
    except Exception:          # offline without the vocabulary file: ids only
        BY_ID = {}
    total = sum(n for _, n, _ in words)
    if not total:
        return []
    base = sum(n - (ok or 0) for _, n, ok in words) / total
    out = []
    for wid, n, ok in words:
        if n < MIN_TRIES:
            continue
        miss = n - (ok or 0)
        w = BY_ID.get(wid) or {}
        out.append({"id": wid, "kanji": w.get("kanji") or wid, "reading": w.get("reading", ""),
                    "english": w.get("english", ""), "level": w.get("level", ""), "tries": n, "misses": miss,
                    "miss_rate": miss / n, "score": (miss + PRIOR * base) / (n + PRIOR)})
    out.sort(key=lambda x: (-x["score"], -x["tries"]))
    return out[:top]


def analyze(data: dict) -> dict:
    today = date.fromisoformat(data["today"])
    users, redesign = data["users"], data.get("redesign") or REDESIGN_DAY
    before = [u for u in users if u["join"] < redesign]
    after = [u for u in users if u["join"] >= redesign]
    return {
        "today": data["today"], "redesign": redesign, "tracking_since": data.get("tracking_since"),
        "users": len(users), "churn_days": CHURN_DAYS,
        "funnel": {"all": funnel(users, today), "before": funnel(before, today), "after": funnel(after, today)},
        "cohorts": cohorts(users, today),
        "survival": survival(users, today, redesign),
        "features": features(users, today),
        "usage": usage(users, today),
        "hardest": hardest(data.get("words") or []),
    }
