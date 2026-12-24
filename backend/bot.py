"""
bot.py — Nihongo Telegram bot

Three ways to run it (all share the same user database with the API):
  • Webhook (free hosting, e.g. Vercel): Telegram calls POST /telegram/webhook on the API
  • Inside the API process with polling: RUN_BOT=1 (start.sh)
  • On its own with polling: python bot.py

What it does
  • Opens the Mini App
  • A new word whenever you ask (/word)
  • Quiz polls right in the chat (/quiz)
  • Dictionary: send any word (日本語, kana, romaji or English) to look it up
  • Personal words (/add), stats, leaderboard, settings
  • English or Persian (/language): every message follows the user's choice
"""
import asyncio, html, logging, os, random, re, time
from datetime import datetime
from dotenv import load_dotenv
from telegram import (BotCommand, InlineKeyboardButton, InlineKeyboardMarkup, MenuButtonWebApp,
                      Update, WebAppInfo)
from telegram.constants import ParseMode
from telegram.error import BadRequest, Forbidden, NetworkError
from telegram.ext import (Application, ApplicationBuilder, ApplicationHandlerStop, CallbackQueryHandler,
                          CommandHandler, ContextTypes, MessageHandler, PollAnswerHandler, TypeHandler, filters)

load_dotenv()
import channel, daily, deck, kana, userdb, vocab                      # noqa: E402  (after load_dotenv)
from quizlib import make_choice_details                  # noqa: E402

logging.basicConfig(format="%(asctime)s [%(levelname)s] %(message)s", level=logging.INFO)
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("bot")

TOKEN      = os.getenv("BOT_TOKEN")
WEBAPP_URL = os.getenv("WEBAPP_URL", "https://your-frontend-domain.com")
E = html.escape

from botstr import STR, tr, lang                         # noqa: E402
from quizlib import meaning_of                           # noqa: E402

COMMANDS = STR["en"]["commands"]

# ── Helpers ────────────────────────────────────────────────────────────────────
def open_app_button(user, text=None, path=""):
    return InlineKeyboardButton(text or tr(user, "open_app"), web_app=WebAppInfo(url=WEBAPP_URL + path))


def study_path(user) -> str:
    """Where a "start" button leads: the review while cards wait, else Today with its next step"""
    st = kana.status(user["user_id"])
    q = None if st["first"] else deck.queue(user["user_id"], limit=0)
    return "#review" if (st["due"] if st["first"] else q["due"] + q["new"]) else ""


def lang_buttons():
    return InlineKeyboardMarkup([[InlineKeyboardButton("English", callback_data="lang:en"),
                                  InlineKeyboardButton("فارسی", callback_data="lang:fa")]])


def user_of(update: Update) -> dict:
    u = update.effective_user
    chat = update.effective_chat
    return userdb.ensure_user(u.id, u.first_name, u.username,
                              chat.id if chat and chat.type == "private" else None,
                              language_code=u.language_code)


def plural(user, n, one, many):
    return tr(user, one if n == 1 else many)


def word_card(w: dict, user=None, title: str = "") -> str:
    fa = lang(user) == "fa"
    lines = []
    if title:
        lines.append(f"<b>{E(title)}</b>\n")
    head = f"<b>{E(w['kanji'])}</b>"
    if w["reading"]:
        head += f"  【{E(w['reading'])}】"
    if w.get("romaji") and not fa:
        head += f"  <i>{E(w['romaji'])}</i>"
    lines.append(head)
    meaning = E(meaning_of(w, lang(user)))
    if w.get("hint") and not fa:
        meaning += f"  <i>({E(w['hint'])})</i>"
    lines.append(f"→ {meaning}")
    meta = " · ".join(x for x in (w["level"], None if fa else w.get("pos"),
                                  (w.get("topic_fa") or w.get("topic_ja")) if fa else w.get("topic_en")) if x)
    if meta:
        lines.append(f"<code>{E(meta)}</code>")
    if w.get("example_jp"):
        ex = E(w["example_jp"])
        t = w.get("example_target")
        if t and t in w["example_jp"]:
            ex = ex.replace(E(t), f"<u>{E(t)}</u>", 1)
        tr_ex = (w.get("example_fa") or w["example_en"]) if fa else w["example_en"]
        lines.append(f"\n📝 {ex}\n<i>{E(tr_ex)}</i>")
    return "\n".join(lines)


def add_button(user, word_id: str):
    return InlineKeyboardButton(tr(user, "add_btn"), callback_data=f"add:{word_id}")


def pick_new_word(user: dict) -> dict:
    """A word from the user's level they haven't started yet (falls back to any)."""
    known = userdb.known_word_ids(user["user_id"])
    pool = [w for w in vocab.filter_words(user["level"]) if w["id"] not in known]
    pool = pool or vocab.filter_words(user["level"])
    with_ex = [w for w in pool if w["example_jp"]]
    return random.choice(with_ex or pool)


async def send_word(bot, chat_id: int, w: dict, title: str, user=None):
    await bot.send_message(chat_id, word_card(w, user, title), parse_mode=ParseMode.HTML,
                           reply_markup=InlineKeyboardMarkup([[add_button(user, w["id"])]]))


def path_lines(user: dict) -> str:
    """Today's path as Home shows it: ✅ done, ▫️ still to do"""
    return "\n".join(("✅ " if x["done"] else "▫️ ") + tr(user, f"path_{x['id']}") for x in daily.path(user["user_id"]))


def today_text(user: dict) -> str:
    q = deck.queue(user["user_id"], limit=0)
    s = userdb.streak(user["user_id"], user)
    lines = [tr(user, "today", level=E(user["level"])), path_lines(user), "",
             tr(user, "due", n=q["due"]) + (tr(user, "due_missed", n=q["missed"]) if q["missed"] else ""),
             tr(user, "new_left", n=q["new"]),
             tr(user, "done_today", n=q["done_today"]),
             tr(user, "streak", n=s["current"], days=plural(user, s["current"], "day", "days"))
             + ("" if s["studied_today"] or not s["current"] else tr(user, "keep_it"))]
    if user.get("exam_date"):
        left = (datetime.fromisoformat(user["exam_date"]).date() - userdb.today(user)).days
        if left >= 0:
            lines.append(tr(user, "exam_in", n=left, days=plural(user, left, "day", "days")))
    return "\n".join(lines)

# ── Commands ───────────────────────────────────────────────────────────────────
async def start(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    """The welcome card with one button into the app: the waving cat moving (frontend/public/welcome.mp4,
    shown by Telegram like a GIF), else the still card (welcome.jpg), else the words alone. Both are
    drawn by tools/build_welcome.py. The app's first run then asks the goal (the alphabet or a JLPT
    level), so the bot asks nothing more."""
    user = user_of(update)
    name = E(update.effective_user.first_name or "")
    # from a channel post (/start w_N5-0001): the button opens that word or kanji
    item = ctx.args[0] if ctx.args and re.fullmatch(r"[wk]_[\w-]{1,40}", ctx.args[0], re.ASCII) else ""
    buttons = InlineKeyboardMarkup([[open_app_button(user, tr(user, "open_now"), item and "#" + item)], *lang_buttons().inline_keyboard])
    card = dict(caption=tr(user, "welcome_card", name=name), parse_mode=ParseMode.HTML, reply_markup=buttons)
    base = WEBAPP_URL.rstrip("/")
    try:
        await update.message.reply_animation(base + "/welcome.mp4", **card)
        return
    except Exception as e:                           # Telegram couldn't fetch or play it: the still card
        log.info("welcome animation failed: %s", e)
    try:
        await update.message.reply_photo(base + "/welcome.jpg", **card)
    except Exception as e:                           # no picture (address not reachable): the words still come
        log.info("welcome picture failed: %s", e)
        await update.message.reply_text(card["caption"], parse_mode=ParseMode.HTML, reply_markup=buttons)


async def help_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    user = user_of(update)
    text = "\n".join(f"/{c}: {E(d)}" for c, d in tr(user, "commands"))
    text += tr(user, "help_extra")
    await update.message.reply_text(text, parse_mode=ParseMode.HTML)


async def language_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    user = user_of(update)
    if ctx.args and ctx.args[0].lower() in ("en", "fa", "english", "persian", "farsi", "فارسی"):
        code = "en" if ctx.args[0].lower() in ("en", "english") else "fa"
        user = userdb.update_settings(user["user_id"], lang=code)
        return await update.message.reply_text(tr(user, "lang_set"))
    await update.message.reply_text(tr(user, "choose_lang"), reply_markup=lang_buttons())


async def today_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    user = user_of(update)
    path = study_path(user)
    button = open_app_button(user, tr(user, "start_reviews") if path else None, path)
    await update.message.reply_text(today_text(user), parse_mode=ParseMode.HTML,
                                    reply_markup=InlineKeyboardMarkup([[button]]))


def kanji_card(ch: str, user) -> str:
    import kanji
    d = kanji.info(ch)
    fa = lang(user) == "fa"
    lines = [f"<b>{E(ch)}</b>  {E(d['fa'] if fa else d['kw'])} · {d['level']} · " + tr(user, "kanji_strokes", n=d["strokes"])]
    if d["on"]:
        lines.append(f"{tr(user, 'kanji_on')}: {E('、'.join(d['on']))}")
    if d["kun"]:
        lines.append(f"{tr(user, 'kanji_kun')}: {E('、'.join(k.replace('.', '') for k in d['kun']))}")
    if d["words"]:
        lines.append(f"\n<b>{tr(user, 'kanji_words')}</b>")
        for w in d["words"][:5]:
            mean = (w.get("persian") if fa else "") or w["english"]
            reading = f" 【{E(w['reading'])}】" if w["reading"] else ""
            lines.append(f"• {E(w['kanji'])}{reading} {E(mean[:60])}")
    if not fa:
        lines.append(f"\n💡 <i>{E(d['story'])}</i>")
    lines.append("\n<i>KANJIDIC (EDRDG) · KanjiVG</i>")
    return "\n".join(lines)


async def kanji_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    """/kanji 休: one kanji; /kanji alone: your kanji progress."""
    import kanji
    user = user_of(update)
    arg = "".join(ctx.args or []).strip()
    button = InlineKeyboardMarkup([[open_app_button(user, tr(user, "kanji_btn"), "#kanji")]])
    if not arg:
        o = kanji.overview(user["user_id"])
        text = tr(user, "kanji_status", learned=o["learned"], mastered=o["mastered"], due=o["due"]) + tr(user, "kanji_hint")
    elif arg[0] in kanji.K:
        text = kanji_card(arg[0], user)
    else:
        text = tr(user, "kanji_unknown")
    await update.message.reply_text(text, parse_mode=ParseMode.HTML, reply_markup=button)


async def word_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    user = user_of(update)
    await send_word(ctx.bot, update.effective_chat.id, pick_new_word(user), tr(user, "new_word"), user)


async def stats_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    user = user_of(update)
    s = userdb.stats(user["user_id"])
    lines = [tr(user, "progress"),
             tr(user, "streak_best", n=s["streak"]["current"], best=s["streak"]["best"]),
             tr(user, "answers_pct", n=s["total_reviews"], pct=s["accuracy"]), ""]
    for lv in s["levels"]:
        if lv["learning"] or lv["mastered"] or lv["level"] == user["level"]:
            done = lv["learning"] + lv["mastered"]
            bar = "▓" * round(10 * done / lv["total"]) + "░" * (10 - round(10 * done / lv["total"]))
            lines.append(f"<code>{lv['level']} {bar}</code> "
                         + tr(user, "level_line", mastered=lv["mastered"], learning=lv["learning"], total=lv["total"]))
    if s["most_missed"]:
        lines.append(tr(user, "needs_practice") + "、".join(E(m["kanji"]) for m in s["most_missed"][:6]))
    await update.message.reply_text("\n".join(lines), parse_mode=ParseMode.HTML,
                                    reply_markup=InlineKeyboardMarkup([[open_app_button(user, tr(user, "full_stats"), "#stats")]]))


async def leaderboard_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    user = user_of(update)
    lb = userdb.leaderboard(user["user_id"])
    if not lb["board"]:
        text = tr(user, "lb_empty")
    else:
        medals = {1: "🥇", 2: "🥈", 3: "🥉"}
        rows = [tr(user, "lb_row", medal=medals.get(e["rank"], str(e["rank"]) + "."), name=E(e["name"]),
                   n=e["week"], streak=e["streak"]) + (tr(user, "lb_you") if e["me"] else "") for e in lb["board"]]
        text = tr(user, "lb_title") + "\n".join(rows)
        if lb["me"] and not lb["me"]["public"]:
            text += tr(user, "lb_hidden")
    await update.message.reply_text(text, parse_mode=ParseMode.HTML)


async def settings_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    u = user_of(update)
    text = tr(u, "settings", level=u["level"], perday=u["new_per_day"],
              name=E(u["public_name"] or tr(u, "hidden")), exam=u["exam_date"] or tr(u, "not_set"))
    await update.message.reply_text(text, parse_mode=ParseMode.HTML)


async def _set(update: Update, ok_key: str, fmt: dict = None, **values):
    user = user_of(update)
    try:
        userdb.update_settings(user["user_id"], **values)
        await update.message.reply_text("✅ " + tr(user, ok_key, **(fmt or {})))
    except ValueError as e:
        await update.message.reply_text(tr(user, "level_locked" if str(e) == "locked" else "bad_value"))


async def level_cmd(update, ctx):
    if not ctx.args or ctx.args[0].upper() not in vocab.LEVELS:
        return await update.message.reply_text(tr(user_of(update), "usage_level"))
    await _set(update, "level_set", {"level": ctx.args[0].upper()}, level=ctx.args[0].upper())


async def perday_cmd(update, ctx):
    if not ctx.args or not ctx.args[0].isdigit():
        return await update.message.reply_text(tr(user_of(update), "usage_perday"))
    await _set(update, "perday_set", {"n": int(ctx.args[0])}, new_per_day=int(ctx.args[0]))


async def name_cmd(update, ctx):
    if not ctx.args:
        return await update.message.reply_text(tr(user_of(update), "usage_name"))
    name = " ".join(ctx.args)
    if name.lower() == "off":
        return await _set(update, "name_off", public_name=None)
    await _set(update, "name_set", {"name": name[:24]}, public_name=name)


async def exam_cmd(update, ctx):
    if not ctx.args:
        return await update.message.reply_text(tr(user_of(update), "usage_exam"))
    if ctx.args[0] == "off":
        return await _set(update, "exam_off", exam_date=None)
    await _set(update, "exam_set", {"date": ctx.args[0]}, exam_date=ctx.args[0])


async def add_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    """/add 猫舌 ねこじた can't handle hot food   or   /add 猫舌 | ねこじた | can't handle hot food"""
    user = user_of(update)
    raw = update.message.text.partition(" ")[2].strip()
    if "|" in raw:
        parts = [p.strip() for p in raw.split("|")]
        if len(parts) >= 3:
            word, reading, meaning = parts[0], parts[1], " | ".join(parts[2:])
        else:
            word, reading, meaning = parts[0], "", parts[-1] if len(parts) > 1 else ""
    else:
        bits = raw.split(" ", 2)
        if len(bits) < 2:
            return await update.message.reply_text(tr(user, "usage_add"))
        if len(bits) == 3 and all("぀" <= ch <= "ヿ" for ch in bits[1]):
            word, reading, meaning = bits
        else:
            word, reading, meaning = bits[0], "", raw.partition(" ")[2]
    try:
        w = userdb.add_my_word(user["user_id"], word, reading, meaning)
    except ValueError as e:
        return await update.message.reply_text(str(e))
    await update.message.reply_text(
        tr(user, "added", word=E(w["kanji"]), reading=(" 【" + E(w["reading"]) + "】") if w["reading"] else "",
           meaning=E(w["english"])), parse_mode=ParseMode.HTML)


async def mywords_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    user = user_of(update)
    words = userdb.my_words(user["user_id"])
    if not words:
        return await update.message.reply_text(tr(user, "no_mywords"))
    lines = [f"• <b>{E(w['kanji'])}</b>{' 【' + E(w['reading']) + '】' if w['reading'] else ''}: {E(w['english'])}"
             for w in words[-40:]]
    await update.message.reply_text(tr(user, "mywords", n=len(words)) + "\n".join(lines),
                                    parse_mode=ParseMode.HTML)

# ── Dictionary lookup (any plain text) ────────────────────────────────────────
async def lookup(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    user = user_of(update)
    q = update.message.text.strip()
    if len(q) > 40:
        return
    import kanji
    if len(q) == 1 and q in kanji.K:
        await update.message.reply_text(kanji_card(q, user), parse_mode=ParseMode.HTML,
                                        reply_markup=InlineKeyboardMarkup([[open_app_button(user, tr(user, "kanji_btn"), "#kanji")]]))
    hits = vocab.search(q, limit=3)
    mine = [w for w in userdb.my_words(user["user_id"]) if q in (w["kanji"], w["reading"])]
    hits = (mine + hits)[:3]
    if not hits:
        return await update.message.reply_text(tr(user, "no_match", q=q))
    for w in hits:
        markup = None if w.get("custom") else InlineKeyboardMarkup([[add_button(user, w["id"])]])
        await update.message.reply_text(word_card(w, user), parse_mode=ParseMode.HTML, reply_markup=markup)


async def on_button(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    q = update.callback_query
    user = user_of(update)
    kind, _, arg = q.data.partition(":")
    if kind == "add":
        added = userdb.add_card(user["user_id"], arg)
        await q.answer(tr(user, "added_toast") if added else tr(user, "already"))
    elif kind == "quiz":
        await q.answer()
        await send_quiz_poll(ctx, update.effective_chat.id, user, left=int(arg or 5))
    elif kind == "bc":
        await on_broadcast_button(update, ctx, arg)
    elif kind == "gh":
        await on_givehearts_button(update, ctx, arg)
    elif kind == "kana" and arg == "no":
        kana.choose(user["user_id"], "no")
        await q.answer()
        await ctx.bot.send_message(update.effective_chat.id, kana.bot_text(user, "no_ok"))
    elif kind == "lang" and arg in userdb.LANGS:
        user = userdb.update_settings(user["user_id"], lang=arg)
        await q.answer()
        await ctx.bot.send_message(update.effective_chat.id, tr(user, "lang_set"))
    else:
        await q.answer()

# ── Quiz polls ─────────────────────────────────────────────────────────────────
def poll_word(user: dict, lg: str) -> dict:
    """The next poll's word: one answered wrong last time, or met today and not quizzed today, else one of
    the level not quizzed yet. Never one already asked in the last ten minutes (the same /quiz)."""
    uid = user["user_id"]
    seen = userdb.quiz_history(uid)
    just = {i for i, (ts, _) in seen.items() if ts > time.time() - 600}
    fits = lambda ids: [w for i in ids if i not in just and (w := vocab.BY_ID.get(i)) and len(meaning_of(w, lg)) <= 100]
    mine = fits(daily.recent_misses(uid)) or fits(userdb.met_today(uid))
    pool = fits([w["id"] for w in vocab.filter_words(user["level"])])
    fresh = [w for w in pool if w["id"] not in seen]
    # every other question is the learner's own, so a /quiz still brings something new
    if mine and random.random() < 0.5:
        return random.choice(mine)
    return random.choice(fresh or pool or vocab.filter_words(user["level"]))


async def send_quiz_poll(ctx, chat_id: int, user: dict, left: int):
    lg = lang(user)
    w = poll_word(user, lg)
    details = make_choice_details(w, "meaning", last=userdb.last_choices(user["user_id"], w["id"], "poll"), lang=lg)
    userdb.save_last_choices(user["user_id"], w["id"], "poll", details)
    choices = [c["text"][:100] for c in details]
    correct = next(i for i, c in enumerate(details) if c["correct"])
    question = tr(user, "poll_q", word=w["kanji"] + (f"【{w['reading']}】" if w["reading"] else ""))
    ex_tr = (w.get("example_fa") or w["example_en"]) if lg == "fa" else w["example_en"]
    msg = await ctx.bot.send_poll(
        chat_id, question, choices, type="quiz", correct_option_ids=[correct], is_anonymous=False,
        explanation=(w["example_jp"] + "\n" + ex_tr)[:200] if w["example_jp"] else None,
    )
    userdb.save_poll(msg.poll.id, user["user_id"], chat_id, w["id"], correct, left - 1)


async def quiz_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    user = user_of(update)
    n = int(ctx.args[0]) if ctx.args and ctx.args[0].isdigit() else 5
    n = max(1, min(n, 20))
    await update.message.reply_text(tr(user, "quiz_go", n=n, questions=plural(user, n, "question", "questions"),
                                       level=user["level"]))
    await send_quiz_poll(ctx, update.effective_chat.id, user, left=n)


async def on_poll_answer(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    ans = update.poll_answer
    if not ans.option_ids:
        return
    info = userdb.pop_poll(ans.poll_id)
    if not info:
        return
    ok = ans.option_ids[0] == info["correct"]
    userdb.record_quiz(info["user_id"], info["word_id"], ok, "bot:poll")
    if not ok:
        userdb.comes_back(info["user_id"], info["word_id"])          # in tomorrow's flashcards, like a miss in the app
    user = userdb.get_user(info["user_id"])
    if info["left_n"] > 0:
        await send_quiz_poll(ctx, info["chat_id"], user, info["left_n"])
    else:
        await send_sticker(ctx.bot, info["chat_id"], "yatta")
        await ctx.bot.send_message(info["chat_id"], tr(user, "quiz_done"),
                                   reply_markup=InlineKeyboardMarkup([[
                                       InlineKeyboardButton(tr(user, "five_more"), callback_data="quiz:5"),
                                       open_app_button(user, tr(user, "stats_btn"), "#stats")]]))

# ── Scheduled messages ─────────────────────────────────────────────────────────
async def myid_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    """Shows your Telegram id (put it in ADMIN_CHAT_ID to get error alerts)."""
    await update.message.reply_text(tr(user_of(update), "your_id", id=update.effective_user.id))


def _is_admin(update: Update) -> bool:
    admin = os.getenv("ADMIN_CHAT_ID", "").strip()
    return bool(admin) and str(update.effective_user.id) == admin


# ── Stickers: our cat (data/stickers, cut by tools/cut_art.py) ────────────────
STICKERS = {"hello": "👋", "study": "📚", "correct": "✅", "zannen": "😅",
            "streak": "🔥", "oyasumi": "😴", "yatta": "🎉", "arigatou": "🙏"}
STICKER_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "stickers")
_stickers = {"ids": None, "checked": 0.0}


def sticker_set_name(bot) -> str:
    return f"nihongo_cat_by_{bot.username}"


async def sticker_ids(bot) -> dict:
    """{name: file_id} of the bot's sticker set (asked once, then kept; a missing set is asked again
    after 10 minutes)."""
    import time
    if _stickers["ids"] is None and time.time() - _stickers["checked"] > 600:
        _stickers["checked"] = time.time()
        try:
            st = await bot.get_sticker_set(sticker_set_name(bot))
            _stickers["ids"] = {k: x.file_id for k, x in zip(STICKERS, st.stickers)}
        except Exception:
            pass
    return _stickers["ids"] or {}


async def send_sticker(bot, chat_id, name: str):
    """Send one of the cat stickers, if the set exists; never fails the message it goes with."""
    try:
        fid = (await sticker_ids(bot)).get(name)
        if fid:
            await bot.send_sticker(chat_id, fid)
    except Exception as e:
        log.info("sticker %s not sent: %s", name, e)


async def stickers_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    """The cat sticker pack: its link for everyone; the owner's first use creates it."""
    user = user_of(update)
    bot = ctx.bot
    if not await sticker_ids(bot) and _is_admin(update):
        from telegram import InputSticker
        files = [open(os.path.join(STICKER_DIR, f"{k}.png"), "rb") for k in STICKERS]
        try:
            await bot.create_new_sticker_set(
                update.effective_user.id, sticker_set_name(bot), "Nihongo Cat",
                [InputSticker(f, [e], format="static") for f, e in zip(files, STICKERS.values())])
        finally:
            for f in files:
                f.close()
        _stickers.update(ids=None, checked=0.0)
        await sticker_ids(bot)
    if await sticker_ids(bot):
        await send_sticker(bot, update.effective_chat.id, "hello")
        await update.message.reply_text(tr(user, "stickers", link=f"https://t.me/addstickers/{sticker_set_name(bot)}"))
    else:
        await update.message.reply_text(tr(user, "no_stickers"))


def _ai_line() -> str:
    import ai
    u = ai.usage()
    return f"{u['used']}/{u['limit']} calls, {u['cached']} cached" if u["on"] else "off (no GEMINI_API_KEY)"


def _anime_line() -> str:
    import anime
    if not anime.enabled():
        return "off (no ANIME_KEY)"
    used, limit = anime.used_today()
    line = f"{used}/{limit} calls"
    hit, miss = anime.cache_today()
    if hit + miss:
        line += f", cache answered {round(100 * hit / (hit + miss))}% ({hit} of {hit + miss} taps)"
    done, total = anime.fill_progress()
    line += f", words ready {done}/{total}"
    err = anime.last_error()
    if err:
        import html
        from datetime import datetime, timezone
        at = datetime.fromtimestamp(err["at"], timezone.utc).strftime("%H:%M UTC")
        line += f", last error {err.get('status') or 'network'} at {at}: {html.escape(err.get('detail') or '')[:160]}"
    return line


async def admin_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    """Only for the owner (ADMIN_CHAT_ID): how many people use the app. Anyone else gets no reply."""
    if not _is_admin(update):
        return
    import html
    import analytics
    import backup
    pct = lambda k, n: f"{round(100 * k / n)}% ({k}/{n})" if n else "-"
    rank = lambda pairs: "\n".join(f"{i}. {html.escape(x or '?')} · {k}" for i, (x, k) in enumerate(pairs, 1)) or "-"
    from datetime import datetime
    from zoneinfo import ZoneInfo
    n = userdb.app_numbers()
    a = analytics.numbers()
    tz = ZoneInfo(userdb.DEFAULT_TZ)
    saved = backup.last()
    who = "\n".join(
        f"• {html.escape(u['first_name'] or '?')}" + (f" (@{html.escape(u['username'])})" if u.get("username") else "")
        + f" · {datetime.fromtimestamp(u['created_at'] or 0, tz):%b %d}" for u in n["latest"]) or "-"
    text = (f"<b>Nihongo app</b>\n"
            f"👥 Users: <b>{n['users']}</b> (new today {n['new_today']}, this week {n['new_week']})\n"
            f"📚 Ever studied: {n['studied']}\n"
            f"🔥 Active today: {n['active_today']} · last 7 days: {n['active_week']}\n"
            f"✍️ Answers so far: {n['answers']}\n"
            f"🚫 Blocked the bot: {n['blocked']}\n\n"
            f"<b>Opening the app</b>\n"
            f"📱 Today: {a['open_today']} · last 7 days: {a['open_week']}\n"
            f"🆕 New per day: {' '.join(str(k) for _, k in a['new_by_day'])} (oldest → today)\n"
            f"↩️ Came back next day: {pct(*a['back_d1'])} · after a week: {pct(*a['back_d7'])}\n"
            f"💔 Out of hearts today: {a['hearts_out']}\n"
            f"🤖 AI tutor today: {_ai_line()}\n"
            f"🎬 Anime lines today: {_anime_line()}\n"
            f"💾 Last backup: {f'{datetime.fromtimestamp(saved, tz):%b %d, %H:%M} (Japan)' if saved else 'none yet'}\n\n"
            f"<b>Screens (7 days)</b>\n{rank(a['screens'])}\n\n"
            f"<b>Most tapped (7 days)</b>\n{rank(a['taps'])}\n\n"
            f"<b>Newest</b>\n{who}\n\n"
            f"Charts: open the dashboard below. /user @name shows one person's history. "
            f"/export sends a pseudonymous data file for analysis/.")
    await update.message.reply_text(text, parse_mode="HTML", reply_markup=InlineKeyboardMarkup(
        [[open_app_button(None, "📊 Dashboard", "#admin")]]))


async def export_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    """Owner only: a JSON file for the retention notebook (analysis/). No names, usernames or Telegram ids:
    each user is a hash with a new random salt per export, so files can't be linked to people or to each other."""
    if not _is_admin(update):
        return
    import io
    import json
    import retention
    data = retention.dataset()
    buf = io.BytesIO(json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode())
    await update.message.reply_document(buf, filename=f"nihongo_export_{data['today']}.json",
                                        caption=f"{len(data['users'])} users, pseudonymous. Keep it out of GitHub.")


async def user_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    """Owner only: /user <@username or user id> shows one person's activity history. Anyone else gets no reply."""
    if not _is_admin(update):
        return
    import html
    import user_record
    who = " ".join(ctx.args or []).strip()
    if not who:
        await update.message.reply_text("Usage: /user <@username or user id>\nExample: /user @matin")
        return
    uid, close = user_record.find(who)
    if uid is None:
        msg = f"No user {html.escape(who)} found."
        if close:
            msg += "\nDid you mean:\n" + "\n".join(
                f"• {html.escape(u['first_name'] or '?')}" + (f" (@{html.escape(u['username'])})" if u.get("username") else "")
                + f" · <code>/user {u['user_id']}</code>" for u in close)
        else:
            msg += " They need to open the bot first (and a username only works if they have one in Telegram)."
        await update.message.reply_text(msg, parse_mode="HTML")
        return
    rec = user_record.record(uid)
    await update.message.reply_text(user_record.text(rec), parse_mode="HTML")
    await update.message.reply_text(user_record.settings_text(rec), parse_mode="HTML")


async def givehearts_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    """Owner only: /givehearts <@username or user id> [how many, default 100] gives a user extra hearts;
    /givehearts all [how many, default 20] gives everyone extra hearts (with a Give / Cancel preview)."""
    if not _is_admin(update):
        return
    args = ctx.args or []
    if args and args[0].lower() == "all":
        await givehearts_all_preview(update, args[1:])
        return
    try:
        who = args[0]
        n = int(args[1]) if len(args) > 1 else 100
    except (IndexError, ValueError):
        await update.message.reply_text("Usage: /givehearts <@username or user id> [how many]\n"
                                        "Example: /givehearts @matin 100\n"
                                        "Everyone: /givehearts all 20")
        return
    uid = userdb.find_user(who)
    if uid is None:
        await update.message.reply_text(f"No user {who} found. They need to open the bot first "
                                        "(and a username only works if they have one in Telegram).")
        return
    try:
        h = userdb.gift_hearts(uid, n)
    except (KeyError, ValueError):
        await update.message.reply_text("Give between 1 and 10000 hearts.")
        return
    target = userdb.get_user(uid)
    told = True
    try:
        await ctx.bot.send_message(uid, tr(target, "hearts_gift", n=n, h=h["hearts"]))
    except Exception:
        told = False
    await update.message.reply_text(f"❤️ Gave {n} hearts to {userdb.display_name(target)} ({uid}). "
                                    f"They have {h['hearts']} now." + ("" if told else "\n(I couldn't message them.)"))


def _gift_campaign() -> str:
    """One gift to everyone per day: the same day's second /givehearts all gives nobody anything."""
    from zoneinfo import ZoneInfo
    return datetime.now(ZoneInfo(userdb.DEFAULT_TZ)).date().isoformat()


async def givehearts_all_preview(update: Update, args: list[str]):
    """/givehearts all [n]: a preview with Give / Cancel. Nothing changes until Give."""
    try:
        n = int(args[0]) if args else 20
    except ValueError:
        n = 0
    if not 1 <= n <= 10_000:
        await update.message.reply_text("Give between 1 and 10000 hearts. Example: /givehearts all 20")
        return
    campaign = _gift_campaign()
    total = len(userdb.all_users())
    done = userdb.gift_all_done(campaign)
    if done:
        await update.message.reply_text(f"Today's gift to everyone was already given ({done} users). "
                                        "Nobody gets it twice: try again tomorrow if you want another one.")
        return
    await update.message.reply_text(
        f"❤️ Give {n} extra hearts to all {total} users? They go on top of what each one has "
        "(also above the usual 10) and stay until used. Users aren't messaged: say it in your announcement.",
        reply_markup=InlineKeyboardMarkup([[InlineKeyboardButton(f"Give to {total}", callback_data=f"gh:{n}:{campaign}"),
                                            InlineKeyboardButton("Cancel", callback_data="gh:cancel")]]))


async def on_givehearts_button(update: Update, ctx: ContextTypes.DEFAULT_TYPE, arg: str):
    q = update.callback_query
    if not _is_admin(update):
        await q.answer(); return
    await q.edit_message_reply_markup(None)            # no second tap
    if arg == "cancel":
        await q.answer("Cancelled")
        await ctx.bot.send_message(update.effective_chat.id, "Cancelled. Nobody got hearts.")
        return
    n, _, campaign = arg.partition(":")
    await q.answer("Giving…")
    res = userdb.gift_hearts_all(int(n), campaign)
    text = f"✅ Gave {n} hearts to {res['given']} users."
    if res["skipped"]:
        text += f" {res['skipped']} already had today's gift and were skipped."
    await ctx.bot.send_message(update.effective_chat.id, text)


# ── Announcements (owner only) ─────────────────────────────────────────────────
# /broadcast <text> shows a preview with Send / Cancel. Nothing goes out until Send.
# A line with just --- splits it: the part above goes to English users, below to Persian.
BC_SPLIT = "\n---\n"


def _broadcast_parts(text: str) -> dict:
    en, _, fa = text.partition(BC_SPLIT)
    return {"en": en.strip(), "fa": (fa or en).strip()}


def _broadcast_targets() -> list[dict]:
    """Everyone who started the bot and hasn't turned messages off."""
    return [u for u in userdb.all_users() if u.get("notify", 1)]


async def post_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    """Owner: /post [word|kanji|phrase|blank|trio|week|quiz] [night], in the channel right now."""
    if not _is_admin(update):
        return
    import channel_posts
    args = [a.lower() for a in ctx.args or []]
    kind = next((k for k in ("word", "kanji", "blank", "trio", "week", "quiz", "phrase") if any(a.startswith(k[:2]) for a in args)), "word")
    look = "night" if "night" in args else "day"
    try:
        wid = await channel_posts.post(ctx.bot, kind, look)
        await update.message.reply_text(f"✅ Posted a {kind} ({wid}) in {channel_posts.target()}.")
    except Exception as e:
        await update.message.reply_text(f"❌ Couldn't post in {channel_posts.target()}: {e}\n"
                                        "Make the bot an admin of the channel with the right to post messages.")


async def broadcast_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    if not _is_admin(update):
        return
    text = (update.message.text or "").partition(" ")[2].strip()
    if not text:
        await update.message.reply_text(
            "Send /broadcast followed by your message.\n"
            "Optional: put a line with just --- between the English and the Persian text.")
        return
    n = len(_broadcast_targets())
    await update.message.reply_text(f"⬇️ Preview below. Tap Send to send it to {n} users.")
    # the buttons sit on the preview itself, so Send reads the text from the message it's on
    # (no state kept between requests)
    await update.message.reply_text(
        text, do_quote=False,
        reply_markup=InlineKeyboardMarkup([[InlineKeyboardButton(f"Send to {n}", callback_data="bc:send"),
                                            InlineKeyboardButton("Cancel", callback_data="bc:cancel")]]))


async def on_broadcast_button(update: Update, ctx: ContextTypes.DEFAULT_TYPE, arg: str):
    q = update.callback_query
    if not _is_admin(update):
        await q.answer(); return
    chat = update.effective_chat.id
    if arg != "send":
        await q.answer("Cancelled")
        await q.edit_message_reply_markup(None)
        await ctx.bot.send_message(chat, "Cancelled. Nothing was sent.")
        return
    preview = getattr(q.message, "text", None)        # the buttons are on the preview itself
    if not preview:
        await q.answer("Preview not found: send /broadcast again", show_alert=True); return
    await q.answer("Sending…")
    await q.edit_message_reply_markup(None)            # no double sends from a second tap
    parts = _broadcast_parts(preview)
    sent, blocked, failed = [], [], []
    for u in _broadcast_targets():
        name = html.escape(userdb.display_name(u))
        try:
            await ctx.bot.send_message(u["user_id"], parts["fa" if lang(u) == "fa" else "en"])
            sent.append(name)
            if u.get("blocked_at"):
                userdb.set_blocked(u["user_id"], False)
        except Forbidden:                            # blocked the bot or deleted the account
            blocked.append(name)
            userdb.set_blocked(u["user_id"])
        except Exception as e:                       # anything else: say what
            failed.append(f"{name}: {html.escape(str(e))[:80]}")
            log.info("broadcast to %s failed: %s", u["user_id"], e)
        await asyncio.sleep(0.05)                   # stay well under Telegram's limit
    report = [f"✅ <b>Sent to {len(sent)}</b>"] + [f"• {n}" for n in sent]
    if blocked:
        report += ["", f"🚫 <b>Blocked the bot: {len(blocked)}</b>"] + [f"• {n}" for n in blocked]
    if failed:
        report += ["", f"⚠️ <b>Failed: {len(failed)}</b>"] + [f"• {n}" for n in failed]
    await ctx.bot.send_message(chat, "\n".join(report)[:4000], parse_mode="HTML")


async def on_error(update: object, ctx: ContextTypes.DEFAULT_TYPE):
    """A command or button crashed: alert the admin and apologise to the user."""
    import alerts
    what = ""
    if isinstance(update, Update):
        if update.message and update.message.text:
            what = f"message: {update.message.text[:60]}"
        elif update.callback_query:
            what = f"button: {update.callback_query.data}"
    alerts.report("bot", ctx.error, detail=what)
    if isinstance(update, Update) and update.effective_chat:
        try:
            user = userdb.get_user(update.effective_user.id) if update.effective_user else None
            await ctx.bot.send_message(update.effective_chat.id, tr(user, "sorry"))
        except Exception:
            pass

# ── Channel gate ───────────────────────────────────────────────────────────────
async def _member(ctx, uid: int, fresh: bool = False) -> bool:
    """channel.check, asking Telegram through the bot's own connection."""
    if not channel.enabled() or channel._owner(uid):
        return True
    if not fresh and channel._recent(uid):
        return True
    m = None
    for attempt in range(2):
        try:
            m = await ctx.bot.get_chat_member(channel.channel(), uid,
                                              read_timeout=5 if attempt == 0 else 8, connect_timeout=5)
            break
        except (BadRequest, Forbidden) as e:  # Telegram answered with an error (BadRequest is a NetworkError)
            return _gate_error(uid, e)
        except NetworkError as e:            # no answer: TimedOut, connection reset, ...
            if attempt == 0:
                await asyncio.sleep(0.3)
                continue
            channel.network_trouble(e)       # Telegram didn't answer: let them in, alert only if it repeats
            return True
        except Exception as e:
            return _gate_error(uid, e)
    ok = channel.is_member_status(m.status, getattr(m, "is_member", None))
    channel.remember(uid, ok)
    return ok


def _gate_error(uid: int, e: BaseException) -> bool:
    """Telegram answered with an error. "user not found" means not a member; anything else
    (e.g. "member list is inaccessible") usually means the bot lost its admin rights."""
    if "user not found" in str(e).lower() or "participant_id_invalid" in str(e).lower():
        channel.remember(uid, False)
        return False
    channel.alerts.report("channel gate", e, detail="is the bot still an admin of the channel?")
    return True                                      # can't tell: let them in


def join_buttons(user) -> InlineKeyboardMarkup:
    rows = [[InlineKeyboardButton(tr(user, "join_btn"), url=channel.url())]] if channel.url() else []
    return InlineKeyboardMarkup(rows + [[InlineKeyboardButton(tr(user, "joined_btn"), callback_data="join:check")]])


async def gate(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    """Runs before every other handler: non-members get the "join the channel" message only."""
    tg = update.effective_user
    if not channel.enabled() or not tg or tg.is_bot:
        return
    chat = update.effective_chat
    if chat and chat.type != "private":
        return                                       # groups and the channel itself: not gated
    q = update.callback_query
    if q and q.data == "join:check":
        user = user_of(update)
        if await _member(ctx, tg.id, fresh=True):
            await q.answer()
            await q.edit_message_text(tr(user, "join_ok"))
        else:
            await q.answer(tr(user, "join_still"), show_alert=True)
        raise ApplicationHandlerStop
    if await _member(ctx, tg.id):
        return
    if update.poll_answer:
        raise ApplicationHandlerStop                 # nowhere to reply: just ignore it
    user = user_of(update)
    if q:
        await q.answer()
    await ctx.bot.send_message(tg.id, tr(user, "join", channel=channel.channel()), reply_markup=join_buttons(user))
    raise ApplicationHandlerStop


# ── Setup ──────────────────────────────────────────────────────────────────────
async def post_init(app: Application):
    await app.bot.set_my_commands([BotCommand(c, d[:256]) for c, d in COMMANDS])
    # Telegram shows these to people whose Telegram app is in Persian
    await app.bot.set_my_commands([BotCommand(c, d[:256]) for c, d in STR["fa"]["commands"]], language_code="fa")
    # The blue button next to the message box opens the Mini App (no BotFather setup needed)
    if WEBAPP_URL.startswith("https://") and "your-frontend" not in WEBAPP_URL:
        await app.bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(text="Open Nihongo", web_app=WebAppInfo(url=WEBAPP_URL)))


def build_app(polling: bool = True) -> Application:
    """polling=True: long-running bot (python bot.py).
    polling=False: webhook mode, updates are fed in by the API (see main.py)."""
    if not TOKEN:
        raise RuntimeError("BOT_TOKEN is not set")
    builder = ApplicationBuilder().token(TOKEN).post_init(post_init).job_queue(None)
    if not polling:
        builder = builder.updater(None)
    app = builder.build()
    handlers = {
        "start": start, "help": help_cmd, "today": today_cmd, "word": word_cmd, "quiz": quiz_cmd, "kanji": kanji_cmd,
        "stats": stats_cmd, "leaderboard": leaderboard_cmd, "settings": settings_cmd,
        "level": level_cmd, "perday": perday_cmd,
        "name": name_cmd, "exam": exam_cmd, "add": add_cmd, "mywords": mywords_cmd,
        "myid": myid_cmd, "language": language_cmd,
        "stickers": stickers_cmd,
        "admin": admin_cmd, "broadcast": broadcast_cmd, "post": post_cmd, "givehearts": givehearts_cmd,
        "export": export_cmd, "user": user_cmd,   # not in the command menu: owner only
    }
    app.add_handler(TypeHandler(Update, gate), group=-1)      # channel members only (see channel.py)
    for name, fn in handlers.items():
        app.add_handler(CommandHandler(name, fn))
    app.add_handler(CallbackQueryHandler(on_button))
    app.add_handler(PollAnswerHandler(on_poll_answer))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND & filters.ChatType.PRIVATE, lookup))
    app.add_error_handler(on_error)
    return app


def main():
    log.info("Nihongo bot running")
    build_app().run_polling(allowed_updates=Update.ALL_TYPES)


if __name__ == "__main__":
    main()
