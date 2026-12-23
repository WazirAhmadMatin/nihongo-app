"""One user's activity history, for the owner's /user command (ADMIN_CHAT_ID only).

Read-only: it only reads what the app already stores (users, activity, reviews, cards,
counters, badges, paw_ledger, visits, taps). Days are the user's own study days; times are Tokyo time,
like /admin. Taps are kept 60 days (analytics.KEEP_DAYS), so screens and taps cover that window only.
"""
import html
from collections import Counter
from datetime import date, datetime
from zoneinfo import ZoneInfo

import analytics  # noqa: F401  (makes sure the visits/taps tables exist)
import kana
import userdb
import vocab
from userdb import conn


def _when(ts) -> str:
    if not ts:
        return "-"
    return f"{datetime.fromtimestamp(ts, ZoneInfo(userdb.DEFAULT_TZ)):%b %d %Y, %H:%M} JST"


def _ago(d: date | None, today: date) -> str:
    if not d:
        return ""
    n = (today - d).days
    return " (today)" if n == 0 else " (yesterday)" if n == 1 else f" ({n} days ago)"


def find(who: str) -> tuple[int | None, list[dict]]:
    """(user id, []) when found by id or username; else (None, people whose name looks like it)."""
    uid = userdb.find_user(who)
    if uid is not None:
        return uid, []
    name = (who or "").strip().lstrip("@").lower()
    if not name:
        return None, []
    with conn() as c:
        rows = c.execute("SELECT user_id, first_name, username FROM users WHERE LOWER(first_name) LIKE ? "
                         "OR LOWER(username) LIKE ? ORDER BY created_at DESC LIMIT 6",
                         (f"%{name}%", f"%{name}%")).fetchall()
    return None, [dict(r) for r in rows]


def record(uid: int) -> dict | None:
    user = userdb.get_user(uid)
    if not user:
        return None
    today = userdb.today(user)
    with conn() as c:
        one = lambda sql, *a: c.execute(sql, a).fetchone()
        days, saved = userdb.study_days(c, uid)
        tot = one("SELECT COALESCE(SUM(reviews),0), COALESCE(SUM(correct),0) FROM activity WHERE user_id=?", uid)
        kinds = Counter()
        for r in c.execute("SELECT kind, COUNT(*) n, COALESCE(SUM(correct),0) ok FROM reviews WHERE user_id=? GROUP BY kind",
                           (uid,)):
            k = (r["kind"] or "").split(":")[0]
            k = {"srs": "reviews", "quiz": "app quizzes", "bot": "bot polls"}.get(k, k or "other")
            kinds[(k, "n")] += r["n"]
            kinds[(k, "ok")] += r["ok"]
        last_answer = (one("SELECT MAX(ts) FROM reviews WHERE user_id=?", uid) or [None])[0]
        states = userdb.word_states(c, uid)
        cards = (one(f"SELECT COUNT(*) FROM cards WHERE user_id=? AND {userdb.WORD_CARDS}", uid) or [0])[0]
        mastered = (one(f"SELECT COUNT(*) FROM cards WHERE user_id=? AND ivl>=? AND {userdb.WORD_CARDS}", uid, userdb.MASTERED_DAYS) or [0])[0]
        kj = one("SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN mastered IS NOT NULL THEN 1 ELSE 0 END),0) m, "
                 "COALESCE(SUM(CASE WHEN locked IS NOT NULL THEN 1 ELSE 0 END),0) l, MAX(last_review) last "
                 "FROM cards WHERE user_id=? AND kind='kanji'", uid)
        cnt = {r["key"]: r["value"] for r in c.execute("SELECT key, value FROM counters WHERE user_id=?", (uid,))}
        badges = (one("SELECT COUNT(*) FROM badges WHERE user_id=?", uid) or [0])[0]
        paws = (one("SELECT COALESCE(SUM(delta),0) FROM paw_ledger WHERE user_id=?", uid) or [0])[0]
        my_words = (one("SELECT COUNT(*) FROM my_words WHERE user_id=?", uid) or [0])[0]
        visits = [date.fromisoformat(r[0]) for r in c.execute(
            "SELECT day FROM visits WHERE user_id=? ORDER BY day", (uid,))]
        taps = c.execute("SELECT ts, name, detail FROM taps WHERE user_id=? ORDER BY ts", (uid,)).fetchall()

    per_level = {lv: {"known": 0, "learning": 0} for lv in vocab.LEVELS}
    for wid, st in states.items():
        w = vocab.BY_ID.get(wid)
        if w and w["level"] in per_level:
            per_level[w["level"]][st] += 1
    kana_done = kana._done({k: v for k, v in cnt.items() if k.startswith("kana:")})
    ai = Counter()
    for k, v in cnt.items():                              # ai:<kind>:<day> (Pacific days), anime:user:<day>
        p = k.split(":")
        if p[0] == "ai" and len(p) == 3 and p[1] in ("tutor", "explain", "plain"):
            ai[p[1]] += v
        elif p[0] == "anime" and len(p) == 3 and p[1] == "user":
            ai["anime"] += v
    ai_days = {k.split(":")[2] for k in cnt if k.startswith("ai:tutor:")}
    anime_days = {k.split(":")[2] for k in cnt if k.startswith("anime:user:")}
    screens = Counter(t["detail"] for t in taps if t["name"] == "screen")
    tapped = Counter(t["detail"] for t in taps if t["name"] == "tap")
    events = Counter(t["name"] for t in taps if t["name"] not in ("screen", "tap"))   # anime_play, voice, …
    anime_taps = sum(n for x, n in events.items() if x.startswith("anime"))
    tutor_screens = sum(n for d, n in screens.items() if "tutor" in (d or "").lower())
    streak = userdb._streak_from(days, user, saved)
    unlocked = [x for x in (user.get("unlocked") or "").split(",") if x] or [userdb.LADDER[0]]
    hearts = user.get("hearts")
    return {
        "user": user, "today": today, "counters": cnt,
        "joined": user.get("created_at"), "member_at": user.get("member_at"), "blocked_at": user.get("blocked_at"),
        "study_days": len(days), "first_day": days[0] if days else None, "last_day": days[-1] if days else None,
        "saved_days": len(saved), "streak": streak,
        "answers": tot[0], "right": tot[1], "kinds": kinds, "last_answer": last_answer,
        "words": per_level, "cards": cards, "mastered": mastered, "my_words": my_words,
        "kanji": {"learned": kj["n"] if kj else 0, "mastered": kj["m"] if kj else 0, "locked": kj["l"] if kj else 0,
                  "plan": cnt.get("kanji_plan"), "quizzes": cnt.get("kanji_quizzes", 0), "last": _when(kj["last"]) if kj and kj["last"] else None},
        "kana": {"done": len(kana_done), "total": len(kana.LESSONS), "hira": "HT" in kana_done, "kata": "KT" in kana_done,
                 "choice": {v: k for k, v in kana.CHOICES.items()}.get(cnt.get("kana:choice"))},
        "level": user.get("level"), "unlocked": unlocked,
        "hearts": hearts if hearts is not None else userdb.HEARTS_MAX, "hearts_max": userdb.HEARTS_MAX,
        "hearts_day": user.get("hearts_day"), "badges": badges, "paws": paws,
        "visits": len(visits), "first_visit": visits[0] if visits else None, "last_visit": visits[-1] if visits else None,
        "taps": len(taps), "last_tap": taps[-1]["ts"] if taps else None,
        "screens": screens.most_common(8), "tapped": tapped.most_common(8), "events": events.most_common(8),
        "tutor": ai["tutor"], "explain": ai["explain"], "plain": ai["plain"], "tutor_days": len(ai_days),
        "tutor_screens": tutor_screens, "anime": ai["anime"], "anime_days": len(anime_days), "anime_taps": anime_taps,
    }


SHOWN = {"user_id", "first_name", "username", "created_at", "member_at", "blocked_at", "lang", "tz", "level",
         "unlocked", "hearts", "hearts_at", "hearts_day", "new_per_day", "word_time", "reminder_time", "notify",
         "romaji", "public_name", "exam_date", "chat_id"}
NAMED = {"goal", "onboarded", "onboard_day", "kana:choice", "kanji_plan", "kanji_start", "dark_days"}


def settings_text(r: dict) -> str:
    """Second /user message: every setting and choice stored for the person, then the raw rest."""
    import home
    e = lambda s: html.escape(str(s if s is not None else "-"))
    u, cnt, t = r["user"], r["counters"], r["today"]
    onoff = lambda v: "on" if v else "off"
    day_of = lambda n: date.fromordinal(int(n)).isoformat() if n else "-"
    goal = cnt.get("goal")
    goal = home.GOALS[goal - 1] if goal and 1 <= goal <= len(home.GOALS) else "not set"
    exam = u.get("exam_date")
    if exam:
        try:
            exam += f" ({(date.fromisoformat(exam) - t).days} days left)"
        except ValueError:
            pass
    lines = [
        "<b>⚙️ Settings and choices</b>",
        f"🌐 App language: {e({'en': 'English', 'fa': 'Persian'}.get(u.get('lang'), u.get('lang')))}",
        f"🕒 Time zone: {e(u.get('tz'))}",
        f"🎯 Goal (first-run answer): {e(goal)} · onboarded: {'yes, ' + day_of(cnt.get('onboard_day')) if cnt.get('onboarded') else 'no'}",
        f"📆 Daily plan: {e(u.get('new_per_day'))} new words a day (about {home.minutes_of(u.get('new_per_day'))} min)",
        f"📝 Exam date: {e(exam)}",
        f"🔔 Reminders: {onoff(u.get('notify'))} · reminder time {e(u.get('reminder_time'))} · word time {e(u.get('word_time'))}",
        f"🔤 Romaji shown: {onoff(u.get('romaji'))} · alphabet course answer: {e(r['kana']['choice'] or 'not asked')}",
        f"🈷️ Kanji plan: {e(cnt.get('kanji_plan') or 'not set')}" + (f" (started {day_of(cnt.get('kanji_start'))})" if cnt.get("kanji_start") else ""),
        f"🌙 Dark mode: used on {cnt.get('dark_days', 0)} days",
        f"🏷️ Leaderboard name: {e(u.get('public_name') or '(first name)')}",
        f"💬 Chat id: <code>{e(u.get('chat_id'))}</code>",
        "(Telegram's own language and the app theme aren't stored on the server, only the choices above.)",
    ]
    rest = {k: v for k, v in u.items() if k not in SHOWN and v not in (None, "")}
    if rest:
        lines += ["", "<b>Other stored fields</b>", ", ".join(f"{e(k)}={e(v)}" for k, v in sorted(rest.items()))]
    totals, families = {}, Counter()
    for k, v in cnt.items():
        if k in NAMED:
            continue
        if ":" in k:                                  # dated or per-item keys: count them by family
            families[k.split(":")[0]] += 1
        else:
            totals[k] = v
    if totals:
        lines += ["", "<b>Counters</b>", ", ".join(f"{e(k)} {v}" for k, v in sorted(totals.items()))]
    if families:
        lines += ["", "<b>Stored records by kind</b>", ", ".join(f"{e(k)} {n}" for k, n in sorted(families.items()))]
    out = "\n".join(lines)
    return out if len(out) <= 4000 else out[:3990].rsplit(", ", 1)[0] + " …"


def text(r: dict) -> str:
    """The /user reply (Telegram HTML)."""
    e = lambda s: html.escape(str(s if s is not None else "?"))
    u, t = r["user"], r["today"]
    pct = f" ({round(100 * r['right'] / r['answers'])}% right)" if r["answers"] else ""
    name = e(u.get("first_name") or "?") + (f" (@{e(u['username'])})" if u.get("username") else "")
    kinds = " · ".join(f"{k} {r['kinds'][(k, 'n')]} ({r['kinds'][(k, 'ok')]} right)"
                       for k in ("reviews", "app quizzes", "bot polls") if r["kinds"][(k, "n")]) or "-"
    others = [k for (k, part) in r["kinds"] if part == "n" and k not in ("reviews", "app quizzes", "bot polls")]
    for k in others:
        kinds += f" · {e(k)} {r['kinds'][(k, 'n')]}"
    words = "\n".join(f"  {lv}: {w['known']} known, {w['learning']} learning"
                      for lv, w in r["words"].items() if w["known"] or w["learning"]) or "  none yet"
    k, kn = r["kanji"], r["kana"]
    kana_line = f"{kn['done']}/{kn['total']} lessons"
    if kn["hira"] or kn["kata"]:
        kana_line += " · passed " + " and ".join(x for x, ok in (("hiragana", kn["hira"]), ("katakana", kn["kata"])) if ok)
    if kn["choice"]:
        kana_line += f" · chose \"{kn['choice']}\""
    rank = lambda pairs: ", ".join(f"{e(x)} {n}" for x, n in pairs) or "-"
    last_visit = r["last_visit"]
    if r["last_tap"]:
        last_seen = _when(r["last_tap"])
    elif r["last_answer"]:
        last_seen = _when(r["last_answer"])
    else:
        last_seen = "-"
    member = ("✅ yes, last checked " + _when(r["member_at"])) if r["member_at"] else "❌ not confirmed (not a member or never checked)"
    lines = [
        f"<b>👤 {name}</b>",
        f"id <code>{u['user_id']}</code> · language {e(u.get('lang') or 'en')} · time zone {e(u.get('tz'))}",
        f"📅 Joined the bot: {_when(r['joined'])}",
        f"📣 Channel member: {member}",
    ]
    if r["blocked_at"]:
        lines.append(f"🚫 Blocked the bot: {_when(r['blocked_at'])}")
    lines += [
        f"👀 Last seen: {last_seen}" + (f" · last app day {last_visit}{_ago(last_visit, t)}" if last_visit else ""),
        "",
        "<b>Study</b>",
        f"📚 Days studied: {r['study_days']}" + (f" (first {r['first_day']}, last {r['last_day']}{_ago(r['last_day'], t)})"
                                                 if r["first_day"] else ""),
        f"🔥 Streak: {r['streak']['current']} now · best {r['streak']['best']}"
        + (" · studied today" if r["streak"]["studied_today"] else "")
        + (f" · {r['saved_days']} saved days" if r["saved_days"] else ""),
        f"📱 Days the app was opened: {r['visits']}" + (f" (first {r['first_visit']})" if r["first_visit"] else ""),
        f"✍️ Answers: {r['answers']}{pct}",
        f"  {kinds}",
        "",
        "<b>Learned</b>",
        f"🈂️ Words ({r['cards']} in review cards, {r['mastered']} mastered, {r['my_words']} own words):",
        words,
        f"🈷️ Kanji: {k['learned']} learned, {k['mastered']} mastered, {k['locked']} locked in · {k['quizzes']} kanji quizzes"
        + (f" · plan {k['plan']}" if k["plan"] else "") + (f" · last {k['last']}" if k["last"] else ""),
        f"🔤 Kana: {kana_line}",
        f"🎓 Level: {e(r['level'])} · open: {', '.join(r['unlocked'])}",
        "",
        "<b>Rewards</b>",
        f"❤️ Hearts: {r['hearts']}/{r['hearts_max']}" + (f" (as of {r['hearts_day']})" if r["hearts_day"] else "")
        + f" · 🏅 medals {r['badges']} · 🐾 paw points {r['paws']}",
        "",
        "<b>Extras</b>",
        f"🤖 Cat tutor: {r['tutor']} questions on {r['tutor_days']} days, opened {r['tutor_screens']} times (60 days) · "
        f"{r['explain']} quiz \"Why?\""
        + (f" · {r['plain']} plain translations" if r["plain"] else ""),
        f"🎬 Anime: {r['anime']} searches on {r['anime_days']} days · {r['anime_taps']} plays and taps (60 days)",
        "",
        f"<b>Screens (60 days, {r['taps']} events)</b>\n{rank(r['screens'])}",
        f"<b>Most tapped</b>\n{rank(r['tapped'])}",
    ] + ([f"<b>Other events</b>\n{rank(r['events'])}"] if r["events"] else []) + [
    ]
    return "\n".join(lines)
