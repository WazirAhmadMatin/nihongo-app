"""
Nihongo Mini App — FastAPI Backend
Run: uvicorn main:app --reload --port 8000

Vocabulary: data/jlpt_vocab.sqlite (read-only, JLPT N5–N1)   → vocab.py
User data:  data/users.sqlite (progress, reviews, settings)   → userdb.py
Login:      Telegram Mini App initData, verified in auth.py
"""
import boot        # first: it times the start
import userdb      # next: it connects to the database while the rest loads
import asyncio, hashlib, hmac, os, random, re, time
from contextlib import asynccontextmanager
from collections import defaultdict
from typing import Literal, Optional
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

import ai, alerts, anime, analytics, backup, daily, deck, gifs, grammar, grammar_quiz, home, it_japanese, items, kana, kanji, mistakes, retention, rewards, romaji, userdb, vocab
import logging
log = logging.getLogger("api")
from auth import current_user, DEV_MODE
import channel
from vocab import WORDS, BY_ID, LEVELS, filter_words, public
from quizlib import norm, mode_pool, answer_of, make_choice_details, meaning_of

@asynccontextmanager
async def lifespan(_app):
    """With RUN_BOT=1 the Telegram bot runs inside this process, so one service
    (one machine, one users.sqlite) serves both the API and the bot."""
    tg = None
    if os.getenv("RUN_BOT") == "1":
        import bot
        tg = bot.build_app()
        await tg.initialize()
        await tg.start()
        await tg.updater.start_polling(allowed_updates=["message", "callback_query", "poll_answer"])
    yield
    if tg:
        await tg.updater.stop()
        await tg.stop()
        await tg.shutdown()


app = FastAPI(title="Nihongo API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
    max_age=7200,          # the browser asks "may I?" once per address, not again on every visit (Chrome's limit: 2 h)
)
app.add_middleware(GZipMiddleware, minimum_size=1000)   # word lists shrink to about a fifth


class OneTransactionPerRequest:
    """All database work in a request shares one connection and one transaction (userdb.request_scope),
    opened only if the request touches the database. Fewer trips to Neon = faster answers."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        t0 = time.perf_counter()

        async def timed(message):
            """Server-Timing: how long our side took, readable in any browser's network panel"""
            if message["type"] == "http.response.start":
                ms = (time.perf_counter() - t0) * 1000
                message["headers"] = [*message.get("headers", []), (b"server-timing", f"app;dur={ms:.0f}".encode())]
            await send(message)
        with userdb.request_scope():
            await self.app(scope, receive, timed)


app.add_middleware(OneTransactionPerRequest)


@app.exception_handler(Exception)
async def on_unexpected_error(request: Request, exc: Exception):
    """Anything we didn't plan for: tell the admin, give the user a clear message."""
    alerts.report(f"{request.method} {request.url.path}", exc)
    return JSONResponse({"detail": "Something went wrong on our side. Please try again in a minute."},
                        status_code=500)


STATIC = {"Cache-Control": "public, max-age=3600, s-maxage=86400"}   # same for everyone, changes only on deploy

QUIZ_MODES = ("meaning", "reverse", "reading", "cloze")


def me(tg_user: dict = Depends(current_user)) -> int:
    """Authenticated user id; also makes sure the user exists in the DB and may use the app."""
    userdb.fetch_ahead(userdb.basics(tg_user["id"]))
    userdb.ensure_user(tg_user["id"], tg_user.get("first_name"), tg_user.get("username"),
                      language_code=tg_user.get("language_code"))
    if not channel.check(tg_user["id"]):
        raise HTTPException(403, channel.info())          # the app shows "join the channel"
    return tg_user["id"]


@app.post("/channel/check")
def channel_check(tg_user: dict = Depends(current_user)):
    """After "I've joined": ask Telegram again now."""
    userdb.ensure_user(tg_user["id"], tg_user.get("first_name"), tg_user.get("username"),
                      language_code=tg_user.get("language_code"))
    return {"member": channel.check(tg_user["id"], fresh=True), **channel.info()}

@app.get("/channel/preview")
def channel_preview():
    """The join screen: the channel's real member count and latest posts (public, like the channel)."""
    return JSONResponse(channel.preview(), headers={"Cache-Control": "public, max-age=300"})

# ── Models ─────────────────────────────────────────────────────────────────────
class QuizStartRequest(BaseModel):
    level: Optional[str] = None
    topic: Optional[int] = None
    total: int = 10
    mode: str = "meaning"
    missed_only: bool = False
    time_limit: int = 0          # seconds per question, 0 = no limit
    trial: bool = False          # Maneki Legend's Final Trial
    rescue: bool = False         # a streak rescue challenge (costs no hearts)
    test: Optional[str] = None   # a jump-ahead test for this locked level (costs no hearts)
    today: bool = False          # the daily path's quiz: the words met today
    around: Optional[str] = None # "Practice now" on a word page: this word and the words close to it

class EventRequest(BaseModel):
    name: str
    value: str = ""
    tier: int = 0

class AnswerRequest(BaseModel):
    answer: Optional[str] = None
    timed_out: bool = False
    ms: Optional[int] = None

class GradeRequest(BaseModel):
    word_id: str                                # any item id (items.py): a word, K:日, A:あ
    grade: Optional[int] = None                 # 0-3, from the buttons
    results: Optional[dict[str, bool]] = None   # a kanji's own checks instead

class WordIdRequest(BaseModel):
    word_id: str

class AddCardRequest(BaseModel):
    word_id: str
    tomorrow: bool = False          # quiz results: keep today's finished plan finished

class TrackRequest(BaseModel):
    items: list[dict] = []

class ITFinishRequest(BaseModel):
    answers: list[int]

class ITWordRequest(BaseModel):
    id: str

class GrammarFinishRequest(BaseModel):
    right: list[str] = []
    missed: list[str] = []

class KanjiPlanRequest(BaseModel):
    plan: int


class KanjiLessonRequest(BaseModel):
    kanji: list[str]


class KanjiGradeRequest(BaseModel):
    kanji: str
    results: dict[str, bool]


class KanjiQuizRequest(BaseModel):
    section: str = "mixed"
    scope: str = "learned"
    count: int = 10


class KanjiQuizAnswerRequest(BaseModel):
    correct: bool
    kanji: Optional[str] = None       # the kanji asked about: a missed one comes back tomorrow


class KanaChoiceRequest(BaseModel):
    choice: str


class KanaFinishRequest(BaseModel):
    lesson: str
    correct: int
    total: int
    missed: list[str] = []
    right: list[str] = []


class KanjiQuizFinishRequest(BaseModel):
    section: str
    scope: str
    correct: int
    total: int                      # questions asked
    answered: Optional[int] = None  # fewer when time or hearts ran out (None: an older app, all of them)


class MyWordRequest(BaseModel):
    word: str
    reading: str = ""
    meaning: str

class SettingsRequest(BaseModel):
    level: Optional[str] = None
    new_per_day: Optional[int] = None
    tz: Optional[str] = None
    public_name: Optional[str] = None
    exam_date: Optional[str] = None
    lang: Optional[str] = None
    romaji: Optional[bool] = None
    reminder_time: Optional[str] = None
    notify: Optional[bool] = None


class OnboardRequest(BaseModel):
    goal: str
    minutes: int = 10
    reminder: Optional[str] = None       # "20:00"; None = no daily reminder
    tz: Optional[str] = None             # the phone's time zone ("Asia/Tehran"): the reminder and the day follow it
    exam_date: Optional[str] = None
    first: Optional[dict] = None         # the mini lesson's check: {word_id: answered right}

# ── Words ──────────────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    temporary = os.environ.get("VERCEL") and not userdb.IS_PG and "USER_DB" not in os.environ
    storage = "postgres" if userdb.IS_PG else ("temporary (/tmp)" if temporary else "sqlite")
    return {"status": "ok", "words_loaded": len(WORDS), "dev_mode": DEV_MODE, "storage": storage,
            "bot_webhook_ready": bool(os.getenv("BOT_TOKEN") and os.getenv("CRON_SECRET")),
            # where the server and the database are: far apart, every question between them is slow
            "server_region": os.getenv("VERCEL_REGION"), "db_region": userdb.region(),
            "start_ms": boot.report()}


@app.get("/levels")
def get_levels():
    counts = defaultdict(int)
    for w in WORDS:
        counts[w["level"]] += 1
    return JSONResponse({"levels": [{"level": lv, "count": counts[lv]} for lv in LEVELS if counts[lv]]},
                        headers=STATIC)


@app.get("/topics")
def get_topics(level: str):
    topics = {}
    for w in filter_words(level):
        t = w["topic_no"]
        if t is None:
            continue
        e = topics.setdefault(t, {"topic_no": t, "topic_ja": w["topic_ja"],
                                  "topic_en": w["topic_en"], "topic_fa": w["topic_fa"], "count": 0})
        e["count"] += 1
    return JSONResponse({"level": level.upper(), "topics": [topics[k] for k in sorted(topics)]},
                        headers=STATIC)


LOCKED_MSG = "This level is locked. Earn 3 medals of the level before it, or pass its jump-ahead test, to open it."
GRAMMAR_LOCKED_MSG = "These lessons are locked. Finish the grammar of the level before to open them."
NO_HEARTS = "No hearts left. Review your cards to earn one, wait for the next heart, or come back tomorrow for all of them."


def open_levels(uid: int) -> list[str]:
    return userdb.levels(uid)["unlocked"]


def check_level(uid: int, level: Optional[str]):
    if level and level.upper() in vocab.LEVELS and level.upper() not in open_levels(uid):
        raise HTTPException(403, LOCKED_MSG)


def in_open(uid: int, words: list[dict]) -> list[dict]:
    ok = set(open_levels(uid))
    return [w for w in words if w["level"] in ok]


@app.get("/words")
def get_words(level: Optional[str] = None, topic: Optional[int] = None,
              search: Optional[str] = None, limit: int = 100, offset: int = 0, mine: bool = False, fix: bool = False,
              uid: int = Depends(me)):
    if level and level.upper() != "MY":
        check_level(uid, level)
    if search and search.strip() and offset == 0:
        rewards.on_search(uid)               # Detective: searched the word list 50 times
    if mine or fix:                          # the Words tab: the words you have met, newest first (fix: only the ones to fix)
        met = userdb.met_words(uid)
        wrong = userdb.latest_wrong(uid, met) if fix else met
        words = [w for wid in met if wid in wrong and (w := userdb.get_word(uid, wid))]
    elif level and level.upper() == "MY":
        words = userdb.my_words(uid)
        if search:
            q = search.lower()
            words = [w for w in words if q in w["kanji"] or q in w["reading"] or q in w["english"].lower() or q in w.get("persian", "")]
    elif search:
        words = vocab.search(search, level)
        if topic is not None:
            words = [w for w in words if w["topic_no"] == topic]
    else:
        words = filter_words(level, topic)
    if not level and not mine and not fix:
        words = in_open(uid, words)
    limit = max(1, min(limit, 500))
    page = words[offset:offset + limit]
    ids = [w["id"] for w in page]
    in_reviews = set()
    if ids:
        with userdb.conn() as c:
            in_reviews = {r[0] for r in c.execute(
                f"SELECT word_id FROM cards WHERE user_id=? AND word_id IN ({','.join('?' * len(ids))})",
                (uid, *ids))}
    with userdb.conn() as c:
        states = userdb.word_states(c, uid, ids)
    return {
        "words":  [{**public(w), "in_reviews": w["id"] in in_reviews, "state": states.get(w["id"], "new")} for w in page],
        "total":  len(words),
        "offset": offset,
    }


@app.get("/words/{word_id}")
def get_word(word_id: str, uid: int = Depends(me)):
    """The word page, the same wherever a word is tapped: the word, the learner's record with it
    (the app's one known/learning/new rule) and its kanji, each linking to its kanji page."""
    w = userdb.get_word(uid, word_id)
    if not w:
        raise HTTPException(404, "Word not found.")
    lv = w.get("level")
    can_add = lv not in vocab.LEVELS or lv in open_levels(uid)
    return {**public(w), "me": {**userdb.word_record(uid, word_id), "can_add": can_add},
            "kanji_in": kanji.in_word(uid, w.get("kanji", "")),
            "grammar": grammar.with_word(w)}

@app.get("/anime/{word_id}")
def anime_lines(word_id: str, peek: int = 0, uid: int = Depends(me)):
    """"See it in anime": a few short SAFE anime lines that use this word, from Nadeshiko.
    Without a key (or when today's budget is used) items is empty and the app shows the link.
    peek=1 answers from the cache only (never calls Nadeshiko): the app asks it before the tap,
    so cached words open at once."""
    w = userdb.get_word(uid, word_id)
    if not w:
        raise HTTPException(404, "Word not found.")
    return _anime_answer(anime.lines_for(uid, w, peek=bool(peek)), w)


def _anime_answer(out: dict, w: dict):
    """The sheet's answer plus the word's own meaning (shown under each line, since subtitles are
    loose) and whether plain translations are on. Found lines may be kept by the browser for a day."""
    out = {**out, "gloss": {"en": w.get("english") or "", "fa": w.get("persian") or ""},
           "plain": ai.plain_enabled()}
    if not out["items"]:
        return out
    return JSONResponse(out, headers={"Cache-Control": "private, max-age=86400"})


def _anime_plain(uid: int, w: dict, scene_id: str, lang: str) -> dict:
    item = anime.scene(w, scene_id)
    if not item:
        raise HTTPException(404, "Scene not found.")
    meaning = (w.get("persian") if lang == "fa" else "") or w.get("english") or ""
    return ai.plain(uid, scene_id, anime.scene_text(item), {"kanji": w.get("kanji"), "meaning": meaning}, lang)


@app.get("/anime/{word_id}/plain/{scene_id}")
def anime_plain(word_id: str, scene_id: str, lang: str = "en", uid: int = Depends(me)):
    """A plain, literal translation of one cached anime line (Gemini, asked once per scene)."""
    w = userdb.get_word(uid, word_id)
    if not w:
        raise HTTPException(404, "Word not found.")
    return _anime_plain(uid, w, scene_id, lang)

class ClientError(BaseModel):
    message: str
    where: Optional[str] = None


@app.post("/client-error")
def client_error(err: ClientError):
    """The app reports crashes that happen on the user's phone."""
    # Older app copies sent the whole address, which can hold Telegram's sign-in data
    where = re.sub(r"#?tgWeb\S*", "", err.where or "")
    alerts.report("app (phone)", detail=f"{err.message[:500]}\n{where[:300]}")
    return {"ok": True}

def courses_reads(uid: int) -> list:
    """What the courses' places (kana, kanji, words) are worked out from, to fetch in one trip"""
    return [(kanji.CARDS, (uid,)), (kana.KANA_CARDS, (uid,)), (userdb.LATEST_ANSWERS, (uid,))]


# ── Me / settings ──────────────────────────────────────────────────────────────
@app.get("/me")
def get_me(uid: int = Depends(me), quiet: bool = False):
    """Today at a glance. quiet: asked in the middle of something, so a newly opened level is told about later"""
    user = userdb.get_user(uid)
    userdb.fetch_ahead(home.reads(uid, user) + deck.reads(uid, user) + courses_reads(uid)
                       + [(analytics.VISITED, (uid, analytics.today())), (rewards.PAW_SUM, (uid,))])
    analytics.visit(uid)                    # for /admin: who opens the app each day
    r = rewards.on_open(uid, user, visit=not quiet)          # first: a Nap Day may keep yesterday in the streak
    levels = userdb.levels(uid, user, news=not quiet)       # before the queue: a level that isn't open is put back
    q = deck.queue(uid, limit=0)
    quizzes = rewards.quizzes_today(uid, user)
    kanji_step, grammar_step = kanji.today_step(uid), grammar.today_step(uid, levels)
    today_home = home.summary(uid, user)
    out = {
        "user": {k: user[k] for k in ("user_id", "first_name", "level", "new_per_day",
                                      "tz", "public_name", "exam_date", "lang", "romaji")},
        "levels": levels,
        "hearts": userdb.hearts(uid, user),
        "today": {"due": q["due"], "new": q["new"], "kinds": q["kinds"], "done": q["done_today"],
                  "missed": q["missed"], "quizzes": quizzes},
        "path": daily.steps(today_home["word"]["done"], q, quizzes, kanji_step, grammar_step),
        "streak": userdb.streak(uid, user),
        "rewards": {k: r.get(k) for k in ("paw", "naps", "rescue", "nap_used", "rank")},
        "new_badges": r["new_badges"],
        "features": {"it": it_japanese.allowed(uid), "admin": is_owner(uid)},
        "kanji": kanji_step,                  # the kanji stop of today's path (due, next lesson)
        "kana": kana.status(uid),
        "grammar": grammar_step,
        "home": today_home,
    }
    if not quiet:
        rewards.opened(uid)
    return out


@app.post("/onboard")
def post_onboard(req: OnboardRequest, uid: int = Depends(me)):
    """The first-run answers: goal, exam date, minutes a day, reminder time."""
    try:
        return home.onboard(uid, req.goal, req.minutes, req.reminder, req.exam_date, req.first, req.tz)
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.post("/home/word/done")
def post_word_done(uid: int = Depends(me)):
    """The cat tutor's word of the day is done: it joins the reviews."""
    return home.word_done(uid, userdb.get_user(uid))


# ── AI cat tutor (Gemini free tier; scripted fallback in the app) ──────────────
class TutorTurn(BaseModel):
    who: str = "me"
    text: str = ""

class TutorAskRequest(BaseModel):
    text: str
    mode: str = "ask"                    # ask | check (check my sentence)
    history: list[TutorTurn] = []
    word_id: Optional[str] = None

class ExplainRequest(BaseModel):
    word_id: str
    mode: str = "meaning"
    picked: str = ""


@app.get("/tutor/status")
def tutor_status(uid: int = Depends(me)):
    """Can the cat answer free questions today? (No key or no budget left: the app stays scripted.)"""
    return {"on": ai.enabled(), "left": ai.left_today(uid, "tutor"), "per_day": ai.TUTOR_PER_DAY,
            "help_with": daily.help_with(uid, userdb.lang_of(userdb.get_user(uid)))}


@app.post("/tutor/ask")
def tutor_ask(req: TutorAskRequest, uid: int = Depends(me)):
    if req.mode not in ("ask", "check"):
        raise HTTPException(400, "mode must be ask or check")
    user = userdb.get_user(uid)
    w = BY_ID.get(req.word_id) if req.word_id else None
    return ai.ask(uid, req.text, lang=userdb.lang_of(user), level=(user or {}).get("level"), mode=req.mode,
                  history=[t.model_dump() for t in req.history[-4:]], word=w, learner=daily.learner(uid))


_ANSWER_INDEX: dict = {}


def _word_by_answer(text: str, mode: str, lang: str, near: dict) -> Optional[dict]:
    """The word whose answer (for this quiz type) is this text: wrong options are real words."""
    idx = _ANSWER_INDEX.get((mode, lang))
    if idx is None:
        idx = _ANSWER_INDEX[(mode, lang)] = defaultdict(list)
        for x in WORDS:
            try:
                a = answer_of(x, mode, lang)
            except KeyError:
                continue
            if a:
                idx[norm(a)].append(x)
    found = idx.get(norm(text)) or []
    same = [x for x in found if x["level"] == near["level"] and x["id"] != near["id"]]
    return (same or [x for x in found if x["id"] != near["id"]] or [None])[0]


@app.post("/quiz/explain")
def quiz_explain(req: ExplainRequest, uid: int = Depends(me)):
    """"Why?" after a wrong answer: a short AI explanation, or {"text": null} (the app keeps its own)."""
    lang = userdb.lang_of(userdb.get_user(uid))
    if grammar_quiz.is_point(req.word_id) and req.mode in grammar_quiz.MODES:
        return ai.explain_grammar(uid, grammar.BY_ID[req.word_id], req.mode, (req.picked or "")[:200], lang)
    w = BY_ID.get(req.word_id)
    if not w or req.mode not in QUIZ_MODES:
        raise HTTPException(404, "Unknown word.")
    picked = (req.picked or "")[:80]
    return ai.explain(uid, w, req.mode, picked, _word_by_answer(picked, req.mode, lang, w), lang)


@app.put("/me/settings")
def put_settings(req: SettingsRequest, uid: int = Depends(me)):
    values = req.model_dump(exclude_unset=True)
    try:
        user = userdb.update_settings(uid, **values)
    except ValueError as e:
        if str(e) == "locked":
            raise HTTPException(403, LOCKED_MSG)
        raise HTTPException(400, str(e))
    return {"ok": True, "user": user}


class ZoneRequest(BaseModel):
    tz: str


@app.post("/me/zone")
def follow_zone(req: ZoneRequest, uid: int = Depends(me)):
    """The phone's time zone, when it isn't the one we have (people from before it was asked, travellers).
    moved: whether it changed now; if a streak day could be lost, it waits for a later visit"""
    return {"moved": home.follow_zone(uid, req.tz[:60])}


# ── Spaced repetition ──────────────────────────────────────────────────────────
@app.get("/deck")
def review_deck(limit: int = 30, kinds: Optional[str] = None, more: bool = False, uid: int = Depends(me)):
    """Today's review deck: today's share of the words, IT words, kanji and grammar due, then new words (deck.py).
    kinds=kanji: only the kanji of today's share; kinds=kana: only the letters, for a learner still on the
    alphabet course. more=1: cards beyond today's share."""
    if kinds != "kana":
        userdb.fetch_ahead(deck.reads(uid, userdb.get_user(uid)))
    return deck.queue(uid, limit=max(1, min(limit, 100)), only=kinds.split(",") if kinds else None, more=more)


@app.get("/review/queue")
def review_queue(limit: int = 30, uid: int = Depends(me)):
    """The words of the deck alone: for copies of the app opened before the one deck"""
    q = deck.queue(uid, limit=max(1, min(limit, 100)), only=["word", "it"])
    return {
        "due": q["due"], "new": q["new"], "done_today": q["done_today"],
        "items": [{"word": i["word"], "is_new": i["is_new"],
                   "interval": i["interval"]} for i in q["items"]],
    }


@app.post("/review/grade")
def review_grade(req: GradeRequest, uid: int = Depends(me)):
    try:
        res = deck.grade(uid, req.word_id, req.grade, req.results)
    except KeyError:
        raise HTTPException(404, "Word not found.")
    except ValueError as e:
        raise HTTPException(400, str(e))
    old = res.pop("_old")
    res.update(rewards.on_grade(uid, userdb.get_user(uid), 0 if res["again"] else 2, old, res["interval"], req.word_id))
    res["heart_earned"] = userdb.review_heart(uid)          # practice earns hearts back
    if res["heart_earned"]:
        res["hearts"] = userdb.hearts(uid)
    return res


@app.post("/hearts/refill")
def hearts_refill(uid: int = Depends(me)):
    """All hearts back for paw points."""
    h = userdb.hearts(uid)
    if h["hearts"] >= h["max"]:
        return {"hearts": h, "paw": rewards.paw_of(uid)}
    try:
        paw = rewards.spend_paw(uid, userdb.REFILL_COST, "refill")
    except ValueError:
        raise HTTPException(400, f"Not enough paw points: a refill costs {userdb.REFILL_COST}.")
    return {"hearts": userdb.change_hearts(uid, h["max"]), "paw": paw}


@app.post("/review/add")
def review_add(req: AddCardRequest, uid: int = Depends(me)):
    w = userdb.get_word(uid, req.word_id)
    if not w:
        raise HTTPException(404, "Word not found.")
    check_level(uid, w.get("level"))          # no words from a locked level
    return {"added": userdb.add_card(uid, req.word_id, days=1 if req.tomorrow else 0)}

# ── Usage numbers (screens and taps, for the owner's /admin) ─────────────────────
@app.post("/track")
def track(req: TrackRequest, uid: int = Depends(me)):
    return {"kept": analytics.record(uid, req.items)}


# ── Owner dashboard: usage, funnel, cohorts, survival, hardest words ──────────
def is_owner(uid: int) -> bool:
    admin = os.getenv("ADMIN_CHAT_ID", "").strip()
    return bool(admin) and str(uid) == admin


@app.get("/admin/stats")
def admin_stats(uid: int = Depends(me)):
    if not is_owner(uid):
        raise HTTPException(404, "Not found.")
    out = retention.analyze(retention.dataset())
    out["now"] = {k: v for k, v in analytics.numbers().items() if k in ("open_today", "open_week", "hearts_out", "screens", "taps")}
    return out


# ── IT Japanese (the job-to-demo course) ──────────────────────────────────────
def it_user(uid: int = Depends(me)) -> int:
    if not it_japanese.allowed(uid):
        raise HTTPException(404, "Not found.")
    return uid


@app.get("/it")
def it_overview(uid: int = Depends(it_user)):
    return it_japanese.overview(uid)


@app.get("/it/units/{unit_id}")
def it_unit(unit_id: str, uid: int = Depends(it_user)):
    u = it_japanese.unit(uid, unit_id)
    if not u:
        raise HTTPException(404, "Unit not found.")
    return u


@app.post("/it/finish/{task_id}")
def it_finish(task_id: str, req: ITFinishRequest, uid: int = Depends(it_user)):
    try:
        return it_japanese.finish(uid, task_id, req.answers[:20])
    except KeyError:
        raise HTTPException(404, "Not found.")


@app.get("/it/anime/{item_id}")
def it_anime(item_id: str, peek: int = 0, uid: int = Depends(it_user)):
    """"See it in anime" for an IT word or phrase: the same sheet, cache and budget as /anime."""
    w = it_japanese.anime_word(item_id)
    if not w:
        raise HTTPException(404, "Not found.")
    return _anime_answer(anime.lines_for(uid, w, peek=bool(peek)), w)


@app.get("/it/anime/{item_id}/plain/{scene_id}")
def it_anime_plain(item_id: str, scene_id: str, lang: str = "en", uid: int = Depends(it_user)):
    w = it_japanese.anime_word(item_id)
    if not w:
        raise HTTPException(404, "Not found.")
    return _anime_plain(uid, w, scene_id, lang)


@app.post("/it/words")
def it_add_word(req: ITWordRequest, uid: int = Depends(it_user)):
    try:
        return it_japanese.add_word(uid, req.id)
    except KeyError:
        raise HTTPException(404, "Word not found.")

def with_medals(res: dict, new: list) -> dict:
    """A lesson's answer, with the medals it earned (the app shows them)"""
    return {**res, "new_badges": new} if new else res


# ── Hiragana and katakana (the alphabet course: see kana.py) ────────────────────
@app.get("/kana")
def kana_overview(uid: int = Depends(me)):
    return kana.overview(uid)


@app.post("/kana/choice")
def kana_choice(req: KanaChoiceRequest, uid: int = Depends(me)):
    try:
        return kana.choose(uid, req.choice)
    except ValueError:
        raise HTTPException(400, "Unknown choice.")


@app.post("/kana/finish")
def kana_finish(req: KanaFinishRequest, uid: int = Depends(me)):
    try:
        res = kana.finish(uid, req.lesson, req.correct, req.total, req.missed, req.right)
        return with_medals(res, rewards.on_lesson(uid))
    except ValueError:
        raise HTTPException(404, "Lesson not found.")


# ── Grammar (lessons and pages: see grammar.py; its reviews are in the deck) ─────
@app.get("/grammar")
def grammar_overview(uid: int = Depends(me)):
    return grammar.overview(uid)


@app.get("/grammar/lessons/{lesson_id}")
def grammar_lesson(lesson_id: str, uid: int = Depends(me)):
    try:
        return grammar.lesson(uid, lesson_id)
    except KeyError:
        raise HTTPException(404, "Lesson not found.")
    except PermissionError as e:
        raise HTTPException(403, GRAMMAR_LOCKED_MSG if str(e) in grammar.AFTER else LOCKED_MSG)


@app.post("/grammar/lessons/{lesson_id}/finish")
def grammar_finish(lesson_id: str, req: GrammarFinishRequest, uid: int = Depends(me)):
    try:
        res = grammar.finish(uid, lesson_id, req.right, req.missed)
        return with_medals(res, rewards.on_lesson(uid))
    except KeyError:
        raise HTTPException(404, "Lesson not found.")
    except PermissionError as e:
        raise HTTPException(403, GRAMMAR_LOCKED_MSG if str(e) in grammar.AFTER else LOCKED_MSG)
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.get("/grammar/points/{point_id}")
def grammar_point(point_id: str, uid: int = Depends(me)):
    try:
        return grammar.point(uid, point_id)
    except KeyError:
        raise HTTPException(404, "Grammar point not found.")


# ── Kanji (lessons, reviews, quizzes: see kanji.py) ─────────────────────────────
@app.get("/kanji")
def kanji_overview(uid: int = Depends(me)):
    userdb.fetch_ahead(deck.reads(uid, userdb.get_user(uid)) + courses_reads(uid))
    return kanji.overview(uid)


@app.put("/kanji/plan")
def kanji_plan(req: KanjiPlanRequest, uid: int = Depends(me)):
    try:
        return kanji.set_plan(uid, req.plan)
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.get("/kanji/k/{ch}")
def kanji_detail(ch: str, uid: int = Depends(me)):
    try:
        return kanji.detail(uid, ch)
    except KeyError:
        raise HTTPException(404, "Kanji not found.")


@app.get("/kanji/lesson")
def kanji_lesson(uid: int = Depends(me)):
    return kanji.lesson(uid)


@app.post("/kanji/lesson/done")
def kanji_lesson_done(req: KanjiLessonRequest, uid: int = Depends(me)):
    try:
        res = kanji.finish_lesson(uid, req.kanji)
        return with_medals(res, rewards.on_lesson(uid))
    except ValueError:
        raise HTTPException(400, "No kanji in this lesson.")
    except PermissionError:
        raise HTTPException(429, "That's all the new kanji for today. Come back tomorrow!")


@app.get("/kanji/review")
def kanji_review(uid: int = Depends(me)):
    """The kanji of the deck alone: for copies of the app opened before the one deck"""
    q = deck.queue(uid, limit=20, only=["kanji"])
    return {"due": q["due"], "items": q["items"]}


@app.post("/kanji/review/grade")
def kanji_review_grade(req: KanjiGradeRequest, uid: int = Depends(me)):
    """For copies of the app opened before the one deck (now: /review/grade with results)"""
    try:
        res = kanji.grade(uid, req.kanji, req.results)
    except KeyError:
        raise HTTPException(404, "Kanji not found in your reviews.")
    res.pop("_old")
    return res


@app.post("/kanji/quiz")
def kanji_quiz(req: KanjiQuizRequest, uid: int = Depends(me)):
    try:
        return kanji.quiz(uid, req.section, req.scope, req.count)
    except ValueError:
        raise HTTPException(400, "Unknown quiz.")


@app.get("/kanji/cards")
def kanji_cards(scope: str = "learned", count: int = 20, uid: int = Depends(me)):
    """Flashcards for practice: no hearts, nothing graded."""
    try:
        return kanji.cards(uid, scope, count)
    except ValueError:
        raise HTTPException(400, "Unknown scope.")


@app.post("/kanji/quiz/answer")
def kanji_quiz_answer(req: KanjiQuizAnswerRequest, uid: int = Depends(me)):
    """A kanji quiz answer: a wrong one costs a heart, like the word quizzes."""
    h = userdb.hearts(uid) if req.correct else userdb.change_hearts(uid, -1)
    if not req.correct and req.kanji in kanji.K:
        mistakes.quiz_miss(uid, req.kanji)
        userdb.comes_back(uid, items.kanji_id(req.kanji), add=False)      # only kanji already learned
    return {"hearts": h}


@app.post("/kanji/quiz/finish")
def kanji_quiz_finish(req: KanjiQuizFinishRequest, uid: int = Depends(me)):
    res = kanji.finish_quiz(uid, req.section, req.scope, req.correct, req.total, req.answered)
    if req.answered != 0:
        res = with_medals(res, rewards.on_lesson(uid))
    res["paw"] = rewards.paw_of(uid)
    return res

# ── Personal words ─────────────────────────────────────────────────────────────
@app.get("/mywords")
def list_my_words(uid: int = Depends(me)):
    return {"words": [public(w) for w in userdb.my_words(uid)]}


@app.post("/mywords")
def create_my_word(req: MyWordRequest, uid: int = Depends(me)):
    try:
        return public(userdb.add_my_word(uid, req.word, req.reading, req.meaning))
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.delete("/mywords/{word_id}")
def remove_my_word(word_id: str, uid: int = Depends(me)):
    if not userdb.delete_my_word(uid, word_id):
        raise HTTPException(404, "Word not found.")
    return {"deleted": True}

# ── Quiz ───────────────────────────────────────────────────────────────────────
def example_tr(w: dict, lang: str = "en") -> str:
    """Translation of the example sentence in the user's language."""
    return (w.get("example_fa") or w["example_en"]) if lang == "fa" else w["example_en"]


def card_payload(w: dict, mode: str, lang: str = "en") -> dict:
    """Only what the question needs; the rest arrives with the answer."""
    base = {"id": w["id"], "level": w["level"], "pos": w["pos"], "topic_en": w["topic_en"],
            "topic_ja": w["topic_ja"], "topic_fa": w.get("topic_fa", ""), "mode": mode, "lang": lang}
    if mode == "meaning":
        base.update(kanji=w["kanji"], reading=w["reading"], romaji=w["romaji"],
                    example_jp=w["example_jp"], example_target=w["example_target"])
    elif mode == "reverse":
        base.update(meaning=meaning_of(w, lang), hint=w["hint"] if lang == "en" else "")
    elif mode == "reading":
        base.update(kanji=w["kanji"])
    elif mode == "cloze":
        base.update(sentence=w["example_jp"].replace(w["example_target"], "＿＿", 1),
                    example_tr=example_tr(w, lang))
    return base


def _brief(w: dict) -> dict:
    return {k: w[k] for k in ("id", "kanji", "reading", "romaji", "english", "persian", "hint", "level",
                              "example_jp", "example_en", "example_fa", "example_target")}


def quiz_order(pool: list[str], history: dict, total: int, missed_only: bool = False,
               wrong: dict | None = None) -> list[str]:
    """Order of words for one quiz, so you get through all the words as fast as possible:
    words you've never been quizzed on first, then the ones asked longest ago.
    Every 5th question is a word you got wrong last time (if there is one)."""
    new = [w for w in pool if w not in history]
    random.shuffle(new)
    old = sorted((w for w in pool if w in history), key=lambda w: history[w][0])
    missed = [w for w in old if not history[w][1]]
    if missed_only:      # the words missed most first (the list on Progress), then the rest
        wrong = wrong or {}
        return sorted(pool, key=lambda w: (-wrong.get(w, 0), history.get(w, (0,))[0]))[:total]
    order, used = [], set()
    while len(order) < total and (new or old or missed):
        if len(order) % 5 == 4 and missed:
            src = missed
        else:
            src = new or old or missed
        w = src.pop(0)
        if w not in used:
            used.add(w)
            order.append(w)
    return order


def quiz_romaji(w: dict, mode: str, choices: list[dict]) -> dict:
    """Rōmaji for an N5 question (shown if the user turned it on): the word (not when the
    question is its reading), the options, and a fill-in-the-blank sentence without the answer."""
    out = {"choices": [None if mode == "meaning" else
                       romaji.of_choice(c["text"], BY_ID.get(c.get("word_id")) if c.get("word_id") else None)
                       for c in choices]}
    if mode == "meaning":
        out["word"] = w.get("romaji") or None
    ex = romaji.example(w["id"])
    if mode == "cloze" and ex and ex["target"]:
        out["sentence"] = [ex["pre"], ex["post"]]
    if mode == "meaning" and ex:
        out["example"] = vocab.public(w).get("example_romaji")
    return out


def _make_card(uid: int, q: dict, index: int) -> dict:
    """Build question number index+1 of this quiz: {"payload": what the app shows, "current": the
    word and its options, kept to check the answer}."""
    order = q.get("order") or []
    wid = order[index] if index < len(order) else random.choice(q["pool"])   # small pool: repeat
    lang = q.get("lang", "en")
    base = {"card_number": index + 1, "quiz_total": q["total"], "time_limit": q["time_limit"],
            "first_time": not userdb.has_met(uid, wid)}          # a wrong answer then costs no heart
    if grammar_quiz.is_point(wid):
        g = grammar_quiz.make(uid, wid, lang)
        choices = g["choices"]
        return {"payload": {**base, **g["card"], "choices": [c["text"] for c in choices],
                            **({"choice_segs": [c["segs"] for c in choices]} if g["mode"] == "grammar" else {}),
                            "reveal": {"answer": g["answer"], "why": [c["why"] for c in choices],
                                       "word": grammar_quiz.brief(grammar.BY_ID[wid], lang)}},
                "current": {"word_id": wid, "mode": g["mode"], "card": g["card"], "answer": g["answer"], "choices": choices}}
    mode = quiz_mode(q, index)
    w = BY_ID[wid]
    # Never the same layout twice in a row: the right answer moves, earlier wrong options are swapped
    choices = make_choice_details(w, mode, last=userdb.last_choices(uid, wid, mode), lang=lang)
    userdb.save_last_choices(uid, wid, mode, choices)
    payload = {**base, **card_payload(w, mode, lang), "choices": [c["text"] for c in choices],
               **({"roma": quiz_romaji(w, mode, choices)} if w["level"] == "N5" else {}),
               # what the app needs to mark the answer the moment it is tapped (the server still records
               # and checks it); a determined user could read this, which is fine for a study quiz
               "reveal": {"answer": answer_of(w, mode, lang), "why": [c["why"] for c in choices],
                          "word": public(w)}}
    return {"payload": payload, "current": {"word_id": wid, "choices": choices}}


def quiz_mode(q: dict, index: int) -> str:
    """The quiz type of question index+1: one type for the whole quiz, or each its own (jump-ahead test)."""
    modes = q.get("modes")
    return modes[index] if modes and index < len(modes) else q["mode"]


def level_test_order(below: list[str], total: int, history: dict) -> tuple[list[str], list[str]]:
    """Words and quiz types for a jump-ahead test: half the questions from the level right below
    the one being opened, the rest from the levels under it; the four quiz types in turn, unseen
    words first. A word that doesn't fit a type is asked by its meaning."""
    top, rest = below[-1], below[:-1]
    slots = [top if i % 2 == 0 or not rest else rest[(i // 2) % len(rest)] for i in range(total)]
    random.shuffle(slots)
    by_level = {lv: filter_words(lv) for lv in below}
    order, modes, used = [], [], set()
    for i, lv in enumerate(slots):
        mode = QUIZ_MODES[i % len(QUIZ_MODES)]
        pool = [w for w in mode_pool(by_level[lv], mode) if w["id"] not in used]
        if not pool:
            mode, pool = "meaning", [w for w in mode_pool(by_level[lv], "meaning") if w["id"] not in used]
        if not pool:
            continue
        random.shuffle(pool)
        pool.sort(key=lambda w: w["id"] in history)             # unseen words first
        w = pool[0]
        used.add(w["id"])
        order.append(w["id"])
        modes.append(mode)
    return order, modes


def next_card(uid: int, q: dict) -> dict:
    """Move on to the next question and return it. The one after it is built now too and sent along
    as "upcoming", so the app can show it the moment an answer is tapped, without waiting for us."""
    nxt = q.pop("upcoming", None)
    if not nxt or nxt["payload"]["card_number"] != q["done"] + 1:
        nxt = _make_card(uid, q, q["done"])
    q["seen"].append(nxt["current"]["word_id"])
    q["current"] = nxt["current"]
    card = dict(nxt["payload"])
    if q["done"] + 1 < q["total"]:
        q["upcoming"] = _make_card(uid, q, q["done"] + 1)
        card["upcoming"] = q["upcoming"]["payload"]
    return card


TODAY_GRAMMAR = 3      # grammar questions in the path's quiz, at most
TODAY_MIN = 4          # fewer words met today: the path's quiz is the usual one at the user's level


def words_around(uid: int, word_id: str, n: int = 6) -> list[str]:
    """A word page's "Practice now": the word, then words sharing a kanji with it, then its topic;
    words you have met come first, all from open levels"""
    w = BY_ID.get(word_id)
    if not w:
        return []
    ok = set(open_levels(uid))
    if w["level"] not in ok:
        return []
    chars = {ch for ch in w["kanji"] if ch in kanji.K}
    near = [x for x in WORDS if x["id"] != word_id and x["level"] in ok and chars & set(x["kanji"])]
    near += [x for x in WORDS if x["id"] != word_id and x["level"] in ok and x.get("topic_no") == w.get("topic_no")
             and x not in near]
    with userdb.conn() as c:
        met = userdb.word_states(c, uid, [x["id"] for x in near])
    near.sort(key=lambda x: x["id"] not in met)          # stable: met words first, kanji before topic
    return [word_id] + [x["id"] for x in near[:n - 1]]


@app.post("/quiz/start")
def quiz_start(req: QuizStartRequest, uid: int = Depends(me)):
    if req.mode not in (*QUIZ_MODES, "grammar"):
        raise HTTPException(400, f"mode must be one of {', '.join(QUIZ_MODES)}, grammar")
    if req.mode == "grammar" and (req.trial or req.test or req.rescue):
        raise HTTPException(400, "This quiz is about words.")
    if req.trial:                # the Final Trial has fixed rules, and one try a month
        try:
            t = rewards.start_trial(uid)
        except ValueError as e:
            raise HTTPException(400, str(e))
        req = req.model_copy(update={"level": t["level"], "total": t["total"], "time_limit": t["secs"],
                                     "topic": None, "missed_only": False})
    below = None
    if req.test:                 # a jump-ahead test: uses up today's try for that level
        try:
            below = userdb.start_level_test(uid, req.test.upper())
        except ValueError as e:
            raise HTTPException(400, str(e))
        req = req.model_copy(update={"level": None, "topic": None, "missed_only": False, "trial": False,
                                     "rescue": False, "total": userdb.TEST_QUESTIONS, "time_limit": 0})
    # the Final Trial, a streak rescue and a jump-ahead test have their own rules; every other quiz needs a heart
    free = bool(below) or bool(req.trial) or (bool(req.rescue) and bool(rewards.rescue_status_for(uid)))
    if not free and userdb.hearts(uid)["hearts"] <= 0:
        raise HTTPException(403, NO_HEARTS)
    check_level(uid, req.level)               # a locked level, whatever kind of quiz
    wrong = userdb.wrong_counts(uid)
    if below:
        order, modes = level_test_order(below, userdb.TEST_QUESTIONS, userdb.quiz_history(uid))
        q = {"mode": "mixed", "modes": modes, "test": req.test.upper(), "lang": userdb.lang_of(userdb.get_user(uid)),
             "pool": order, "total": len(order), "order": order, "time_limit": 0,
             "done": 0, "correct": 0, "streak": 0, "seen": [], "history": [],
             "wrong": {k: v for k, v in wrong.items() if k in BY_ID}, "current": None,
             "missed_before": {}, "level": None, "path_level": None, "trial": False, "free": True}
        q.update(rewards.on_quiz_start(uid))
        card = next_card(uid, q)
        userdb.save_quiz(uid, q)
        return card
    points = []                               # grammar in this quiz: only points already studied
    if req.mode == "grammar":
        points = grammar_quiz.studied(uid)
        if req.missed_only:
            points = [i for i in points if i in wrong]
        if not points:
            raise HTTPException(404, "No grammar to ask yet. Finish a grammar lesson first.")
    elif req.today:
        points = grammar_quiz.met_today(uid)[:TODAY_GRAMMAR]
    elif req.missed_only and req.mode == "meaning" and not req.level:
        points = [i for i in grammar_quiz.studied(uid) if i in wrong]
    today_ids = userdb.met_today(uid) if req.today else words_around(uid, req.around) if req.around else []
    if req.mode == "grammar":
        words = []
        req = req.model_copy(update={"total": min(req.total, len(points)), "level": None, "topic": None})
    elif len(today_ids) >= TODAY_MIN:             # the daily path's quiz: today's words (else the usual quiz)
        words = [BY_ID[wid] for wid in today_ids]
        req = req.model_copy(update={"total": min(req.total, len(words) + len(points)), "level": None, "topic": None,
                                     "missed_only": False})
    elif req.missed_only:
        words = [w for wid in wrong if (w := BY_ID.get(wid))]
        if req.level:
            words = [w for w in words if w["level"] == req.level.upper()]
    else:
        words = filter_words(req.level, req.topic)
    words = in_open(uid, words)               # "all levels" means the open ones
    pool = mode_pool(words, req.mode) if words else []
    if not pool and not points:
        if req.mode == "cloze":
            raise HTTPException(404, "No fill-in-the-blank sentences for this selection yet.")
        if req.missed_only:
            raise HTTPException(404, "No missed words yet. Nice!")
        raise HTTPException(404, "No words found for this selection.")
    total = max(1, min(req.total, 100))
    history = userdb.quiz_history(uid)
    ids = [w["id"] for w in pool]
    if req.today and points and ids:          # words first, the grammar of the day at the end
        order = quiz_order(ids, history, max(1, total - len(points)), False, wrong) + points
        total = min(total, len(order))
    else:
        order = quiz_order(ids + points, history, total, req.missed_only, wrong)
    ids += points
    total = min(total, len(order))            # few words to ask: a shorter quiz, not the same word again and again
    q = {"mode": req.mode, "lang": userdb.lang_of(userdb.get_user(uid)), "pool": ids, "total": total,
         "order": order, "time_limit": max(0, min(req.time_limit or 0, 300)),
         "done": 0, "correct": 0, "streak": 0, "seen": [], "history": [],
         "wrong": {k: v for k, v in wrong.items() if k in BY_ID or k in points}, "current": None}
    # for Comeback Cat: words still missed, so a word that came back once doesn't count again in every quiz
    q["missed_before"] = {wid: 1 for wid in order if wid in wrong and not history.get(wid, (0, False))[1]}
    q["level"] = req.level.upper() if req.level and not req.missed_only and req.topic is None else None
    q["path_level"] = req.level.upper() if req.level and not req.missed_only else None   # level medals
    q["trial"] = bool(req.trial)
    q["free"] = free
    q.update(rewards.on_quiz_start(uid))                                # right answers in a row so far
    card = next_card(uid, q)
    userdb.save_quiz(uid, q)
    return card


@app.get("/quiz/progress")
def quiz_progress(level: Optional[str] = None, topic: Optional[int] = None, mode: str = "meaning",
                  uid: int = Depends(me)):
    """How many words of this selection you've already met in quizzes."""
    if mode not in QUIZ_MODES:
        raise HTTPException(400, "Unknown quiz type.")
    ids = [w["id"] for w in mode_pool(filter_words(level, topic), mode)]
    history = userdb.quiz_history(uid)
    seen = sum(1 for i in ids if i in history)
    # "Fix mistakes": the words a missed-only quiz of this type would ask (open levels, like /quiz/start)
    wrong = [w for wid in userdb.wrong_counts(uid) if (w := BY_ID.get(wid))
             and (not level or w["level"] == level.upper())]
    to_fix = len(mode_pool(in_open(uid, wrong), mode))
    points = grammar_quiz.studied(uid)
    if mode == "meaning" and not level:
        missed = userdb.wrong_counts(uid)
        to_fix += sum(i in missed for i in points)
    return {"seen": seen, "total": len(ids), "missed": sum(1 for i in ids if i in history and not history[i][1]),
            "to_fix": to_fix, "grammar": len(points)}


@app.post("/quiz/answer")
def quiz_answer(req: AnswerRequest, uid: int = Depends(me)):
    q = userdb.load_quiz(uid)
    if not q or not q.get("current"):
        raise HTTPException(400, "No active quiz. Start a new one.")
    cur, lang = q["current"], q.get("lang", "en")
    choices, point = cur["choices"], grammar.BY_ID.get(cur["word_id"])
    if point:                                              # a grammar question (grammar_quiz.py)
        w, mode, answer = grammar_quiz.brief(point, lang), cur["mode"], cur["answer"]
        shown, brief, full = cur["card"], w, w
    else:
        w, mode = BY_ID[cur["word_id"]], quiz_mode(q, q["done"])
        answer = answer_of(w, mode, lang)
        shown, brief, full = card_payload(w, mode, lang), _brief(w), public(w)
    timed_out = bool(req.timed_out)
    ok = (not timed_out) and norm(req.answer or "") == norm(answer)
    first_time = not userdb.has_met(uid, w["id"])          # never met before: a wrong guess costs no heart
    userdb.record_quiz(uid, w["id"], ok, f"quiz:{mode}")
    rewards.on_answer(uid, q, ok, w["id"], max(0, min(int(req.ms or 0), 600000)), timed_out, met=not first_time)
    q["done"] += 1
    if ok:
        q["correct"] += 1
        q["streak"] += 1
    else:
        q["streak"] = 0
        q["wrong"][w["id"]] = q["wrong"].get(w["id"], 0) + 1
    # a miss is in tomorrow's flashcards (a word of a level that isn't open yet waits for it)
    back = not ok and userdb.comes_back(uid, w["id"], add=not point and w["level"] in open_levels(uid))
    # explanations for every option, for the answer feedback and the review
    detailed = []
    for c in choices:
        cw = BY_ID.get(c["word_id"]) if c.get("word_id") else None
        detailed.append({"text": c["text"], "correct": c["correct"], "why": c["why"],
                         "word": _brief(cw) if cw and not c["correct"] else None})
    q["history"].append({
        "n": q["done"], "card": shown, "word": brief, "answer": answer, "back": back,
        "picked": None if timed_out else req.answer, "correct": ok, "timed_out": timed_out,
        "ms": max(0, min(int(req.ms or 0), 600000)), "choices": detailed, "first_time": first_time,
    })
    heart = None
    if not ok and not q.get("free") and not first_time:
        heart = userdb.change_hearts(uid, -1)          # never below 0; the quiz always runs to the end
    heart = heart or userdb.hearts(uid)
    finished = q["done"] >= q["total"]
    out_of_hearts = heart["hearts"] <= 0 and not q.get("free")      # can't start another quiz yet
    result = {
        "correct": ok, "answer": answer, "word": full, "choices": detailed, "timed_out": timed_out,
        "streak": q["streak"], "quiz_done": q["done"], "quiz_total": q["total"],
        "quiz_correct": q["correct"], "finished": finished,
        "hearts": heart, "out_of_hearts": out_of_hearts, "first_time": first_time,
    }
    if finished:
        result["summary"] = _summary(q, uid)
        r = rewards.on_quiz_end(uid, result["summary"], q["mode"], q)
        if q.get("test"):       # a jump-ahead test: the level opens at 85%
            passed = q["done"] >= q["total"] and result["summary"]["pct"] >= userdb.TEST_PCT
            result["test"] = {"level": q["test"], "passed": passed, "pct": result["summary"]["pct"],
                              "need": userdb.TEST_PCT}
            if passed:
                result["levels"] = userdb.pass_level_test(uid, q["test"])
        result["new_badges"] = r.pop("new_badges")
        result["rewards"] = r
        userdb.delete_quiz(uid)
    else:
        card = next_card(uid, q)
        result["upcoming"] = card.pop("upcoming", None)
        result["next_card"] = card
        userdb.save_quiz(uid, q)
    return result


def _summary(q: dict, uid: int = None) -> dict:
    hist = q["history"]
    coverage = None
    if uid is not None:
        history = userdb.quiz_history(uid)
        coverage = {"seen": sum(1 for i in q["pool"] if i in history), "total": len(q["pool"])}
    times = [h["ms"] for h in hist if not h["timed_out"]]
    return {
        "correct": q["correct"], "total": q["done"], "mode": q["mode"], "lang": q.get("lang", "en"),
        "pct": round(q["correct"] / q["done"] * 100) if q["done"] else 0,
        "time_limit": q["time_limit"],
        "avg_ms": round(sum(times) / len(times)) if times else None,
        "timed_out": sum(1 for h in hist if h["timed_out"]),
        "coverage": coverage,
        "history": hist,
    }


@app.post("/quiz/stop")
def quiz_stop(uid: int = Depends(me)):
    q = userdb.load_quiz(uid)
    userdb.delete_quiz(uid)
    rewards.on_quiz_stop(uid, (q or {}).get("done", 0))
    if not q:
        return {"stopped": True, "summary": {"correct": 0, "total": 0, "pct": 0, "history": []}}
    return {"stopped": True, "summary": _summary(q, uid)}

# ── Cat GIFs for the results screen (GIPHY) ───────────────────────────────────
@app.get("/cats")
def get_cats(avoid: str = "", n: int = 3):
    """A few random win and lose cats. The app preloads one of each during the quiz."""
    skip = {a for a in avoid.split(",") if a}
    n = max(1, min(n, 5))
    try:
        return {"win": gifs.pick("win", n, skip), "lose": gifs.pick("lose", n, skip), "source": "giphy"}
    except Exception as e:   # GIPHY or the DB having a bad moment must never break the results screen
        log.warning("cats failed: %s", e)
        return {"win": [], "lose": [], "source": "giphy"}


@app.get("/cats/refresh")
def refresh_cats(request: Request, key: Optional[str] = None):
    """Daily cron (vercel.json): re-fill the GIF stock. Needs CRON_SECRET."""
    _check_key(key, request)
    if not gifs.api_key():
        raise HTTPException(503, "GIPHY_API_KEY is not set.")
    return {k: len(gifs.refresh(k)) for k in ("win", "lose")}


# ── Stats ──────────────────────────────────────────────────────────────────────
@app.get("/stats")
def get_stats(uid: int = Depends(me)):
    userdb.fetch_ahead(userdb.stats_reads(uid, userdb.get_user(uid)) + courses_reads(uid))
    return {**userdb.stats(uid), "road": road(uid), "week": userdb.week(uid)}


@app.get("/learn")
def get_learn(uid: int = Depends(me)):
    """The Learn tab: how far each course is (what comes next in each is in /me)"""
    userdb.fetch_ahead(courses_reads(uid))
    return road(uid)


def road(uid: int) -> dict:
    """The road to the next level (the Learn and Me tabs): the alphabet, the level's words, kanji and grammar,
    one rule each (words: known = latest answer right; kanji: learned in a lesson; grammar: lessons done)."""
    lv = userdb.levels(uid)
    cur = lv["current"] or "N5"
    with userdb.conn() as c:
        known = userdb.known_per_level(c, uid).get(cur, 0)
    k = kana.status(uid)
    return {"level": cur, "next": lv["next"],
            "kana": {"done": k["done"], "total": k["total"],
                     "finished": k["reads"]},                             # or never needed: it leaves the lists
            "words": {"known": known, "total": len(filter_words(cur))},
            "kanji": kanji.level_count(uid, cur), "grammar": grammar.level_count(uid, cur)}


@app.get("/badges")
def get_badges(uid: int = Depends(me)):
    return rewards.badges(uid)


@app.post("/events")
def post_event(req: EventRequest, uid: int = Depends(me)):
    """Small things only the app sees (cat GIFs, music tracks, taps…) for the fun badges."""
    if req.name == "can_write":              # came straight from a channel link and let the bot write to them
        userdb.ensure_user(uid, chat_id=uid)    # (a private chat's id is the person's own id)
        return {"new_badges": []}
    return rewards.on_event(uid, req.name[:30], req.value, req.tier)


@app.post("/rescue/pay")
def rescue_pay(uid: int = Depends(me)):
    try:
        return rewards.pay_rescue(uid)
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.get("/leaderboard")
def get_leaderboard(uid: int = Depends(me)):
    return userdb.leaderboard(uid)


@app.post("/reset")
def reset(uid: int = Depends(me)):
    """Delete all of this user's progress (keeps settings and personal words)."""
    with userdb._lock, userdb.conn() as c:
        for t in ("cards", "reviews", "activity", "last_choices", "badges", "counters", "paw_ledger", "streak_saves",
                  "kanji_cards"):
            c.execute(f"DELETE FROM {t} WHERE user_id=?", (uid,))
    userdb.delete_quiz(uid)
    return {"reset": True}


# ── Streak reminders (call every 30 minutes: see .github/workflows/reminders.yml) ─
LAST_CALL = "23:00"


def due_reminders(user: dict) -> list[tuple[str, dict]]:
    """Which streak messages this user should get right now, each at most once a day."""
    uid = user["user_id"]
    with userdb.conn() as c:
        f = rewards.Facts(c, uid, user)
        settled = rewards.settle(f)
        day, now = f.today.isoformat(), userdb.now_hhmm(user)
        st, out = f.streak, []
        rescue = rewards.rescue_status(f)
        morning = now >= (user.get("word_time") or "08:00")
        if settled.get("nap_used") and morning and rewards._once(c, uid, f"msg:nap:{day}"):
            out.append(("nap_note", {"n": st["current"]}))
        if rescue and morning and rewards._once(c, uid, f"msg:rescue:{day}"):
            out.append(("rescue_open", {"n": rescue["streak"], "cost": rescue["cost"], "tier": rescue["tier"]}))
        if not st["studied_today"] and st["current"] >= 1:
            if now >= LAST_CALL and rewards._once(c, uid, f"msg:last:{day}"):
                rewards._once(c, uid, f"msg:risk:{day}")       # no evening message after the last call
                out.append(("last_call", {"n": st["current"]}))
            elif now >= (user.get("reminder_time") or "20:00") and rewards._once(c, uid, f"msg:risk:{day}"):
                out.append(("risk", {"n": st["current"], "naps": f.n("naps")}))
        elif (not st["studied_today"] and now >= (user.get("reminder_time") or "20:00")
              and home.goal_of(uid) and rewards._once(c, uid, f"msg:daily:{day}")):
            # the daily reminder set in the first run (no streak yet: the streak message covers the rest)
            w = home.word_of_day(uid, user)
            out.append(("daily", {"m": home.minutes_of(user.get("new_per_day")), "word": w["kanji"]}))
        evening = now >= (user.get("reminder_time") or "20:00")
        if evening and kanji.due_count(uid) and deck.queue(uid, limit=0)["due"] and rewards._once(c, uid, f"msg:kanji:{day}"):
            # kanji are waiting: say what the whole deck holds, but never as a second message
            if not any(k in ("risk", "last_call", "daily") for k, _ in out):
                q = deck.queue(uid, limit=0)
                out.append(("deck_due", {"n": q["due"], "missed": q["missed"]}))
    return out


@app.get("/anime-fill/run")
def run_anime_fill(request: Request, key: Optional[str] = None):
    """Every 30 minutes (GitHub Actions, reminders.yml): look up a few more words on Nadeshiko
    so taps are answered from the cache. Needs CRON_SECRET."""
    _check_key(key, request)
    return anime.fill()


@app.get("/reminders/run")
async def run_reminders(request: Request, key: Optional[str] = None):
    _check_key(key, request)
    import bot
    from botstr import tr
    from telegram import InlineKeyboardMarkup
    from telegram.constants import ParseMode
    from telegram.error import Forbidden
    app_ = await _bot_app()
    sent = failed = 0
    for user in userdb.all_users():
        if not user.get("chat_id") or not user.get("notify"):
            continue
        try:
            for kind, v in due_reminders(user):
                if kind == "rescue_open":
                    text = tr(user, kind, n=v["n"], cost=v["cost"], task=tr(user, "rescue_" + v["tier"]))
                    button = bot.open_app_button(user, tr(user, "save_streak"))
                elif kind == "deck_due":
                    text = tr(user, kind, n=v["n"]) + (tr(user, "deck_missed", n=v["missed"]) if v["missed"] else "")
                    button = bot.open_app_button(user, tr(user, "start_reviews"), "#review")
                elif kind == "daily":
                    text = tr(user, kind, m=v["m"], word=v["word"])
                    button = bot.open_app_button(user, tr(user, "daily_btn"))
                elif kind == "risk":
                    text = tr(user, kind, n=v["n"]) + (tr(user, "risk_nap") if v["naps"] else "")
                    button = bot.open_app_button(user, tr(user, "keep_streak"), bot.study_path(user))
                else:
                    text = tr(user, kind, n=v["n"])
                    button = bot.open_app_button(user, tr(user, "keep_streak"), bot.study_path(user))
                if kind in ("risk", "last_call"):         # the cat, pointing at the clock: 勉強しよう!
                    await bot.send_sticker(app_.bot, user["chat_id"], "study")
                await app_.bot.send_message(user["chat_id"], text, parse_mode=ParseMode.HTML,
                                            reply_markup=InlineKeyboardMarkup([[button]]))
                sent += 1
        except Forbidden:                         # blocked the bot: remember it, carry on
            failed += 1
            userdb.set_blocked(user["user_id"])
        except Exception as e:                    # one failure must not stop the rest
            failed += 1
            log.warning("reminder for %s failed: %s", user["user_id"], e)
    posted = None
    try:                                          # the channel's post every 8 hours
        import channel_posts
        posted = await channel_posts.run(app_.bot)
    except Exception as e:
        alerts.report("channel post", e, detail="is the bot an admin of the channel, allowed to post?")
    saved = await asyncio.to_thread(backup.run, backup.SPARE_AFTER)      # only if the daily cron didn't
    return {"ok": True, "sent": sent, "failed": failed, "channel_post": posted, "backup": saved}


@app.get("/backup/run")
def run_backup(request: Request, key: Optional[str] = None):
    """Vercel cron, once a day: everyone's progress as a file in the owner's chat (backup.py)."""
    _check_key(key, request)
    return {"backup": backup.run(backup.CRON_AFTER)}


@app.get("/channel-posts/run")
async def run_channel_posts(request: Request, key: Optional[str] = None):
    """Vercel crons around each slot (vercel.json): the one in the hour before books the channel's post for
    the exact time (post_worker.py), the one after posts it if that didn't happen, once per slot."""
    _check_key(key, request)
    import channel_posts
    booked = None
    try:
        import post_worker
        booked = await post_worker.book(request.headers.get("x-vercel-oidc-token"))
    except Exception as e:                           # the cron after the slot still posts, only later
        alerts.report("channel post on time", e, detail="the post will come up to an hour late")
    try:
        return {"ok": True, "booked": booked, "posted": await channel_posts.run((await _bot_app()).bot)}
    except Exception as e:
        alerts.report("channel post", e, detail="is the bot an admin of the channel, allowed to post?")
        raise HTTPException(502, "Couldn't post in the channel.")


# ── Telegram webhook (free serverless hosting) ────────────────────────────────
# Set BOT_TOKEN and CRON_SECRET, then open /telegram/setup?key=<CRON_SECRET> once.
CRON_SECRET = os.getenv("CRON_SECRET", "")
_tg = {"app": None, "loop": None}


def _webhook_secret() -> str:
    return hashlib.sha256(("webhook:" + os.getenv("BOT_TOKEN", "")).encode()).hexdigest()[:48]


def _check_key(key: Optional[str], request: Request):
    auth = request.headers.get("authorization", "")
    given = key or (auth[7:] if auth.lower().startswith("bearer ") else "")
    if not CRON_SECRET or not hmac.compare_digest(given, CRON_SECRET):
        raise HTTPException(403, "Wrong or missing key.")


async def _bot_app():
    """The bot in webhook mode, created once per running instance."""
    loop = asyncio.get_running_loop()
    if _tg["app"] is None or _tg["loop"] is not loop:
        import bot
        from telegram.error import NetworkError
        app_ = bot.build_app(polling=False)
        try:
            await app_.initialize()
        except NetworkError as e:        # one missed connection to Telegram shouldn't cost a channel post or a reply
            log.warning("Telegram did not answer (%s): trying once more", type(e).__name__)
            await asyncio.sleep(0.5)
            await app_.initialize()
        _tg.update(app=app_, loop=loop)
    return _tg["app"]


@app.post("/share/progress")
def share_progress(uid: int = Depends(me)):
    """The progress card: the bot sends it to your own chat, ready to forward to a friend."""
    import share
    user = userdb.get_user(uid) or userdb.ensure_user(uid)
    with userdb.conn() as c:
        words = sum(userdb.known_per_level(c, uid).values())
    days = userdb.streak(uid, user).get("current") or 0
    png = share.render_progress(words, days)
    text = share.caption(userdb.lang_of(user), os.getenv("BOT_USERNAME", "NihongoVocabBot"), words, days)
    try:
        sent = share.send_photo(user.get("chat_id") or uid, png, text)
    except Exception:
        sent = False
    if not sent:
        raise HTTPException(503, "Couldn't send the picture. Try again in a minute.")
    return {"ok": True, "words": words, "days": days}


@app.get("/mistakes")
def repeated_mistakes(uid: int = Depends(me)):
    """How many words and kanji this learner keeps getting wrong (the PDF buttons in Words)."""
    found = mistakes.repeated(uid)
    return {"words": len(found["words"]), "kanji": len(found["kanji"]), "least": mistakes.LEAST}


@app.post("/mistakes/pdf")
def mistakes_pdf(part: Literal["words", "kanji"], uid: int = Depends(me)):
    """The repeated mistakes with their meanings as a PDF, words or kanji: the bot sends it to the learner's own chat."""
    found = mistakes.repeated(uid)[part]
    if not found:
        raise HTTPException(404, "No repeated mistakes yet.")
    try:
        sent = mistakes.send(uid, part, found)
    except OSError as e:                             # Telegram didn't take it (a blocked bot, no network)
        log.warning("mistakes pdf not sent: %s", e)
        sent = False
    if not sent:
        raise HTTPException(503, "Couldn't send the PDF. Open the bot's chat, press Start and try again.")
    return {"ok": True, "count": len(found)}


@app.get("/bot/info")
async def bot_info():
    """The bot's username, for share links (t.me/<username>)."""
    try:
        app_ = await _bot_app()
        return JSONResponse({"username": app_.bot.username}, headers={"Cache-Control": "public, max-age=86400"})
    except Exception:
        return {"username": None}


@app.post("/telegram/webhook")
async def telegram_webhook(request: Request):
    secret = request.headers.get("x-telegram-bot-api-secret-token", "")
    if not hmac.compare_digest(secret, _webhook_secret()):
        raise HTTPException(403, "Bad secret.")
    from telegram import Update
    app_ = await _bot_app()
    await app_.process_update(Update.de_json(await request.json(), app_.bot))
    return {"ok": True}


@app.get("/telegram/setup")
async def telegram_setup(request: Request, key: Optional[str] = None):
    """Point Telegram at this server's webhook and register the bot's commands."""
    _check_key(key, request)
    import bot
    app_ = await _bot_app()
    base = os.getenv("PUBLIC_URL") or str(request.base_url).rstrip("/")
    base = base.replace("http://", "https://") if "localhost" not in base else base
    url = f"{base}/telegram/webhook"
    await app_.bot.set_webhook(url, secret_token=_webhook_secret(),
                               allowed_updates=["message", "callback_query", "poll_answer"],
                               drop_pending_updates=True)
    await bot.post_init(app_)
    info = await app_.bot.get_webhook_info()
    return {"ok": True, "webhook": info.url, "pending_updates": info.pending_update_count,
            "menu_button": bot.WEBAPP_URL if bot.WEBAPP_URL.startswith("https://") else "not set (add WEBAPP_URL)"}


boot.mark("loaded")
