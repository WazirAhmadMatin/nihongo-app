"""Hiragana and katakana: the alphabet course for beginners (content in data/kana.json, our own wording).

New users are asked once whether they want to learn the alphabet first. If they say yes, the course
comes before the rest of the app until both final tests are passed (they can put it off any time).

Progress lives in counters:
  kana:choice      1 yes · 2 no (I can read kana) · 3 later (asked, put off)
  kana:l:<lesson>  best score in % (a lesson is done at LEARN_PASS; checkpoints and tests at PASS)
  kana:m:<kana>    how often a kana was missed lately (weak kana for practice; goes down when right)
A lesson's letters also become cards (ids like A:あ, see items.py). They are reviewed apart from the shared
deck, and only while the course comes first: someone reading words practises the letters by reading.
"""
import json
import os
from datetime import timedelta

import items
import userdb
from userdb import conn

DATA = json.load(open(os.path.join(os.path.dirname(__file__), "data", "kana.json"), encoding="utf-8"))
LESSONS = DATA["lessons"]
BY_ID = {L["id"]: L for L in LESSONS}
BY_KANA = {it["k"]: {**it, "script": L["script"]} for L in LESSONS for it in L["items"]}
ITEMS = set(BY_KANA)
PASS = 80                                   # % for checkpoints and final tests
LEARN_PASS = 50                             # % for a lesson's own quiz (missed kana come back in practice)
READS_AT = 100                              # words known that show a learner reads kana
CHOICES = {"yes": 1, "no": 2, "later": 3}
PAW = {"learn": 3, "marks": 3, "combo": 3, "extra": 3, "check": 5, "test": 15}

# The bot's words for the alphabet question (kept here, next to the course)
BOT = {
    "en": {"ask": ("🔤 <b>Can you read Japanese letters yet?</b>\n\n"
                   "Japanese uses two alphabets, hiragana and katakana. If you are new, learn them first: "
                   "short lessons with sound, stroke order, example words and quizzes, in English and Persian. "
                   "It takes about two weeks at 10 minutes a day."),
           "yes": "✅ Yes, teach me the alphabet", "no": "I can already read kana",
           "no_ok": "Great! Everything is open for you. You can still find the alphabet course in Settings."},
    "fa": {"ask": ("🔤 <b>حروف ژاپنی را می‌توانید بخوانید؟</b>\n\n"
                   "ژاپنی دو الفبا دارد: هیراگانا و کاتاکانا. اگر تازه شروع کرده‌اید، اول این‌ها را یاد بگیرید: "
                   "درس‌های کوتاه با صدا، ترتیب نوشتن، واژهٔ نمونه و آزمونک، به فارسی و انگلیسی. "
                   "با روزی ۱۰ دقیقه حدود دو هفته طول می‌کشد."),
           "yes": "✅ نه، از الفبا شروع کنیم", "no": "بله، کانا را بلدم",
           "no_ok": "عالی! همهٔ بخش‌ها برایتان باز است. دورهٔ الفبا همچنان در «تنظیمات» هست."},
}


def bot_text(user: dict, key: str) -> str:
    return BOT[userdb.lang_of(user)][key]


KANA_CARDS = "SELECT COUNT(*) FROM cards WHERE user_id=? AND kind='kana'"


def _rows(c, uid) -> dict:
    return {k: v for k, v in userdb.counters(c, uid).items() if k.startswith("kana:")}


def _done(rows: dict) -> set:
    """Lessons done. Passing a script's final test counts every lesson of that script as done."""
    done = set()
    for L in LESSONS:
        v = rows.get(f"kana:l:{L['id']}")
        if v is not None and v >= (PASS if L["kind"] in ("check", "test") else LEARN_PASS):
            done.add(L["id"])
    for test in ("HT", "KT"):
        if test in done:
            done |= {L["id"] for L in LESSONS if L["script"] == BY_ID[test]["script"]}
    return done


def _studied(c, uid) -> bool:
    """Has this user already studied (word or kanji reviews)? Then they are not new."""
    return bool(c.execute("SELECT 1 FROM cards WHERE user_id=? AND kind<>'kana' LIMIT 1", (uid,)).fetchone())


def _reads(uid: int, choice, started: bool) -> bool:
    """Can this learner read kana without having finished the course? Yes with N4 open, or if they said so
    (and didn't start the course after all), or with READS_AT words known. N5 alone says nothing: everybody
    starts there."""
    if "N4" in ((userdb.get_user(uid) or {}).get("unlocked") or "").split(","):
        return True
    if choice == CHOICES["yes"]:                                  # on the course: it stays until it is finished
        return False
    if choice == CHOICES["no"] and not started:
        return True
    with conn() as c:
        return sum(userdb.known_per_level(c, uid).values()) >= READS_AT


def status(uid: int) -> dict:
    """What Home needs: ask the question? keep the course first? where is the learner?"""
    with conn() as c:
        rows = _rows(c, uid)
        choice = rows.get("kana:choice")
        ask = choice is None and not _studied(c, uid)
        cards = c.execute(KANA_CARDS, (uid,)).fetchone()[0]
    done = _done(rows)
    nxt = next((L for L in LESSONS if L["id"] not in done), None)
    finished = "HT" in done and "KT" in done
    reads = finished or _reads(uid, choice, bool(done))
    first = choice == 1 and not reads                             # the course comes before the rest
    due = 0
    if first and cards:
        import deck                                               # it needs this module
        due = deck.queue(uid, limit=0, only=["kana"])["due"]
    return {"ask": ask, "choice": {v: k for k, v in CHOICES.items()}.get(choice),
            "first": first, "reads": reads,                       # reads: no need to offer the course any more
            "cards": cards, "due": due,           # letters with a card, and those to review today
            "done": len(done), "total": len(LESSONS), "finished": finished,
            "hira": "HT" in done, "next": nxt and {"id": nxt["id"], "title": nxt["title"], "script": nxt["script"],
                                                    "kind": nxt["kind"]}}


def choose(uid: int, choice: str) -> dict:
    if choice not in CHOICES:
        raise ValueError("choice")
    userdb.ensure_user(uid)
    with conn() as c:
        c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?, 'kana:choice', ?)
                     ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value""", (uid, CHOICES[choice]))
    return status(uid)


def overview(uid: int) -> dict:
    """The course and the learner's place in it."""
    with conn() as c:
        rows = _rows(c, uid)
    done = _done(rows)
    open_ = set()
    for script in ("h", "k"):
        track = [L for L in LESSONS if L["script"] == script]
        if script == "k" and "HT" not in done:
            # katakana opens after hiragana; its final test is open any time (for those who know it)
            open_ |= {"KT"} | {L["id"] for L in track if L["id"] in done}
            continue
        for L in track:
            open_.add(L["id"])
            if L["id"] not in done:
                break
        open_ |= {"HT" if script == "h" else "KT"}
    best = {L["id"]: rows[f"kana:l:{L['id']}"] for L in LESSONS if f"kana:l:{L['id']}" in rows}
    weak = sorted((k[7:] for k, v in rows.items() if k.startswith("kana:m:") and v > 0),
                  key=lambda k: -rows[f"kana:m:{k}"])
    learned = sorted({it["k"] for L in LESSONS if L["id"] in done for it in L["items"]})
    return {"lessons": LESSONS, "look_alike": DATA["look_alike"], "done": sorted(done), "open": sorted(open_),
            "best": best, "weak": weak[:20], "learned": learned, "pass": PASS, "learn_pass": LEARN_PASS, "status": status(uid)}


def _weak(c, uid: int, k: str, missed: bool):
    if missed:
        c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,1)
                     ON CONFLICT(user_id, key) DO UPDATE SET value=CASE WHEN counters.value>=5 THEN 5
                     ELSE counters.value+1 END""", (uid, f"kana:m:{k}"))
    else:
        c.execute("UPDATE counters SET value=value-1 WHERE user_id=? AND key=? AND value>0", (uid, f"kana:m:{k}"))


def _to_deck(c, uid: int, user: dict, day, wrong: list, good: list, taught: set):
    """What a lesson, test or practice round means for the review cards. Letters the lesson taught get a
    card: back in 2 days, or tomorrow if missed. A test or practice adds only what was missed (someone
    who reads kana already gets no cards for it). A right answer on a card that is due reviews it."""
    if not wrong and not good:
        return
    have = {items.text_of(r["word_id"]): userdb._card_dict(r) for r in c.execute(
        "SELECT * FROM cards WHERE user_id=? AND kind='kana'", (uid,))}
    ago = lambda k: userdb.days_since(have.get(k), user, day)
    for k in wrong:
        userdb.save_card(c, uid, items.kana_id(k), userdb.schedule(have.get(k), 0, ago(k)), day + timedelta(days=1), day,
                         reviewed=k in have)
    for k in good:
        card = have.get(k)
        if (card and card["due"] <= day.isoformat()) or (not card and k in taught):
            new = userdb.schedule(card, 2, ago(k))
            userdb.save_card(c, uid, items.kana_id(k), new, day + timedelta(days=round(new["interval"])), day,
                             reviewed=bool(card))


def on_review(uid: int, k: str, right: bool):
    """Graded in the review deck: the course's practice of weak letters follows"""
    with conn() as c:
        _weak(c, uid, k, not right)


def finish(uid: int, lesson_id: str, correct: int, total: int, missed: list, right: list) -> dict:
    L = BY_ID.get(lesson_id)
    if L is None and lesson_id != "practice":
        raise ValueError("lesson")
    total = max(1, min(int(total), 60))
    correct = max(0, min(int(correct), total))
    pct = round(100 * correct / total)
    user = userdb.get_user(uid) or userdb.ensure_user(uid)
    day = userdb.today(user)
    paw = 0
    with conn() as c:
        before = _done(_rows(c, uid))
        if L:
            c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,?)
                         ON CONFLICT(user_id, key) DO UPDATE SET value=MAX(counters.value, excluded.value)"""
                      .replace("MAX(", "GREATEST(" if userdb.IS_PG else "MAX("), (uid, f"kana:l:{lesson_id}", pct))
        # weak kana: a miss counts up (to 5), a right answer counts down
        wrong = [k for k in dict.fromkeys(missed or []) if k in ITEMS][:30]
        miss = set(missed or [])
        good = [k for k in dict.fromkeys(right or []) if k in ITEMS and k not in miss][:60]
        for k in wrong:
            _weak(c, uid, k, True)
        for k in good:
            _weak(c, uid, k, False)
        _to_deck(c, uid, user, day, wrong, good, taught={it["k"] for it in L["items"]} if L else set())
        # kana work keeps the streak going, like word and kanji reviews
        c.execute("""INSERT INTO activity(user_id, day, reviews, correct, new_words) VALUES (?,?,?,?,0)
                     ON CONFLICT(user_id, day) DO UPDATE SET reviews=activity.reviews+excluded.reviews,
                     correct=activity.correct+excluded.correct""", (uid, day.isoformat(), total, correct))
        after = _done(_rows(c, uid))
        if L and lesson_id in after and lesson_id not in before:
            import rewards
            paw = PAW[L["kind"]] if rewards._paw(c, uid, f"kana:{lesson_id}", PAW[L["kind"]]) else 0
    passed = L is not None and lesson_id in after
    return {"pct": pct, "correct": correct, "total": total, "passed": passed, "paw_earned": paw,
            "newly": sorted(after - before), "status": status(uid)}
