"""The learner's day, worked out in one place for Home, the bot and the cat tutor.

path()     today's stops: the word of the day → the review deck → the kanji and grammar lessons (each once
           its course is started) → a quiz on what was met today. Home draws it, /today lists it.
learner()  what the cat tutor should know: grammar studied, recent mistakes, today's words. It only
           names items of our own lists (never text the learner typed), so it is safe in a prompt.
"""
import deck
import grammar
import grammar_quiz
import home
import items
import kanji
import rewards
import userdb
import vocab
from userdb import conn


def steps(word_done: bool, q: dict, quizzes: int, kanji_step: dict, grammar_step: dict) -> list[dict]:
    """q: the deck's counts (deck.queue)"""
    todo = q["due"] + q["new"]
    out = [{"id": "word", "done": word_done},
           {"id": "cards", "done": todo == 0, "n": todo, "missed": q["missed"]}]
    if kanji_step["started"]:
        # kanji in today's deck come first: the lesson opens after them
        due = q["kinds"].get("kanji", 0)
        lesson = kanji_step["lesson_open"] and not kanji_step["lessons_today"]
        out.append({"id": "kanji", "done": not due and not lesson, "locked": due > 0,
                    "next": kanji_step["next"] if lesson else ""})
    if grammar_step["started"] and (grammar_step["next"] or grammar_step["today"]):
        out.append({"id": "grammar", "done": grammar_step["today"], "lesson": grammar_step["next"]})
    out.append({"id": "quiz", "done": quizzes > 0, "locked": todo > 0 and quizzes == 0})
    return out


def path(uid: int) -> list[dict]:
    user = userdb.get_user(uid) or userdb.ensure_user(uid)
    levels = userdb.levels(uid, user)
    return steps(home.word_of_day(uid, user)["done"], deck.queue(uid, limit=0), rewards.quizzes_today(uid, user),
                 kanji.today_step(uid), grammar.today_step(uid, levels))


# ── What the cat tutor knows about the learner ────────────────────────────────
RECENT_MISSES, RECENT_GRAMMAR, TODAY_WORDS = 6, 8, 8


def _label(item_id: str) -> str | None:
    kind = items.kind_of(item_id)
    if kind == "grammar":
        p = grammar.BY_ID.get(item_id)
        return p and f"{p['pattern']} ({p['meaning_en']})"
    if kind == "kanji":
        k = kanji.K.get(items.text_of(item_id))
        return k and f"{items.text_of(item_id)} ({k['kw']})"
    w = vocab.BY_ID.get(item_id)
    return w and f"{w['kanji']} ({w['english']})"


def recent_misses(uid: int, n: int = RECENT_MISSES) -> list[str]:
    """Ids of words, kanji and grammar whose latest answer was wrong, the newest first"""
    with conn() as c:
        rows = c.execute("SELECT word_id, correct FROM reviews WHERE user_id=? ORDER BY ts DESC LIMIT 400", (uid,)).fetchall()
    last = {}
    for wid, ok in rows:
        last.setdefault(wid, ok)
    return [i for i, ok in last.items() if not ok and _label(i)][:n]


def studied_grammar(uid: int, n: int = RECENT_GRAMMAR) -> list[str]:
    """Ids of the grammar points studied, the last lesson's first"""
    order = {i: at for at, i in enumerate(x for L in grammar.LESSONS for x in L["points"])}
    return sorted(grammar_quiz.studied(uid), key=lambda i: -order[i])[:n]


def learner(uid: int) -> str:
    """A few lines about this learner for the tutor's prompt; "" when there is nothing yet"""
    names = lambda ids: "; ".join(filter(None, map(_label, ids)))
    lines = [("Grammar studied, latest first", names(studied_grammar(uid))),
             ("Answered wrong last time", names(recent_misses(uid))),
             ("Words met today", names(userdb.met_today(uid)[:TODAY_WORDS]))]
    return "\n".join(f"- {k}: {v}" for k, v in lines if v)


def help_with(uid: int, lang: str) -> str | None:
    """What the tutor offers to explain: the latest mistake, else the latest grammar point"""
    ids = recent_misses(uid, 1) or studied_grammar(uid, 1)
    if not ids:
        return None
    if items.kind_of(ids[0]) == "grammar":
        return grammar_quiz.pattern(grammar.BY_ID[ids[0]], lang)
    return items.text_of(ids[0]) if items.kind_of(ids[0]) == "kanji" else vocab.BY_ID[ids[0]]["kanji"]
