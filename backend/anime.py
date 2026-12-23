""""See it in anime": short anime lines that use a word, from Nadeshiko (https://nadeshiko.co).

The Nadeshiko maintainers allowed one shared API key for the whole bot (GitHub issue
Natsume-197/Nadeshiko#770), on these terms, which this module keeps:
  • caching results is fine, but we never copy the corpus, republish it or train on it:
    we ask only when someone taps the button, for one word, and keep a few lines per word;
  • images and audio play straight from Nadeshiko's servers (we only pass their URLs on;
    Nadeshiko offers no playable video, so the app shows the picture and plays the audio);
  • only SAFE-rated lines are shown (filtered in the request AND again on the answer);
  • the app shows a small "from Nadeshiko" link.

Quota (their free key: 10,000 requests a month, 150 a minute, Dec 2026):
  • NADESHIKO_API_KEY (or ANIME_KEY) unset → no calls; the app shows a plain link to their website.
  • ANIME_DAILY_LIMIT (default 300) → calls a day for the whole app (UTC), about 9,000 a month.
  • ANIME_MINUTE_LIMIT (default 60) → calls a minute for the whole app.
  • ANIME_PER_USER (default 40)     → calls a day for one user (cached words are free).
  • answers are cached per word and shared by everybody: kept for good (ANIME_CACHE_DAYS, default 0 = never expire),
    and an older answer is still shown whenever a new call can't be made (budget used up,
    Nadeshiko down), so a word that was ever found never comes back empty. A word with no lines
    is remembered for ANIME_EMPTY_HOURS (default 720, 30 days).
  • one call keeps up to KEEP lines (one per show first), so more scenes can be shown later with
    no extra calls; the app gets SHOW of them for now.
  • a call is counted BEFORE it is made; a 429 from Nadeshiko closes the rest of the day.
  • /admin shows how many taps the cache answered today (anime:hit / anime:miss counters).

Background fill (Matin, Dec 18: "as close to unlimited as the free key allows"):
  • /anime-fill/run (CRON_SECRET; GitHub Actions calls it every 30 minutes) looks up words nobody
    has opened yet, one call per word, N5 first, then N4, IT, N3, N2, N1. Answers are kept for good,
    so once every word has one the fill stops calling (ANIME_REFRESH_DAYS > 0 re-asks old ones).
  • ANIME_FILL_DAILY (default 200) → fill calls a day; ANIME_FILL_BATCH (default 6) → per run.
  • the fill also counts in ANIME_DAILY_LIMIT and stops ANIME_FILL_ROOM (default 100) calls short
    of it, so live taps always keep room. 300 a day ≈ 9,000 a month, under the 10,000 key limit.
    ~9,400 searchable terms → about 7 weeks for the first pass.
"""
import hashlib
import json
import logging
import os
import re
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from urllib.parse import quote

from userdb import conn

API = "https://api.nadeshiko.co/v1/search"
SITE = "https://nadeshiko.co/en/search/"
TIMEOUT = 6                                    # seconds; Vercel's free functions stop at 10+
SHOW = 4                                       # lines the app shows for a word
KEEP = 12                                      # lines cached per word (room for "more scenes" later)
TAKE = 12                                      # lines asked for in the one call (12 is what Nadeshiko
                                               # accepted; 40 broke every search on Dec 18)
TAG = "anime:"                                 # counters keys (user -1 = the whole app)
log = logging.getLogger("anime")

_KANJI = re.compile(r"[\u4e00-\u9fff々]")
_JA = re.compile(r"[\u3040-\u30ff\u4e00-\u9fff々ー]")


def _key() -> str:
    """The API key: NADESHIKO_API_KEY, or ANIME_KEY (the name used in Vercel)."""
    return (os.getenv("NADESHIKO_API_KEY", "").strip() or os.getenv("ANIME_KEY", "").strip())


def enabled() -> bool:
    return bool(_key())


def _limit(name: str, default: int) -> int:
    try:
        return max(0, int(os.getenv(name, default)))
    except ValueError:
        return default


# ── which text to search ────────────────────────────────────────────────────────
def term_of(word: dict) -> str | None:
    """The text to search for a word, or None when a search would be useless.
    '〜さん' → 'さん', '(お)さけ' → 'おさけ', 'カレー(ライス)' → 'カレー', 'スマホ／スマートフォン' → 'スマホ'."""
    for raw in (word.get("kanji") or "", word.get("reading") or ""):
        t = re.split(r"[／/・、,，;；]", raw.strip())[0]
        t = re.sub(r"^\((.+?)\)", r"\1", t)                 # leading optional part is kept: (お)さけ
        t = re.sub(r"[(（].*?[)）]", "", t)                  # other optional parts are dropped
        t = re.sub(r"[〜~～…\s]", "", t)
        if not _JA.search(t):
            continue                                       # '0', 'ATM': not Japanese enough to search
        if len(t) < 2 and not _KANJI.search(t):
            continue                                       # one kana ('つ') matches everything
        return t[:20]
    return None


def site_link(term: str | None) -> str:
    return SITE + quote(term or "", safe="")


# ── budget ─────────────────────────────────────────────────────────────────────
def _count(c, uid: int, key: str) -> int:
    row = c.execute("SELECT value FROM counters WHERE user_id=? AND key=?", (uid, key)).fetchone()
    return int(row[0]) if row else 0


def _bump(c, uid: int, key: str) -> None:
    c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,1)
                 ON CONFLICT(user_id, key) DO UPDATE SET value=counters.value+1""", (uid, key))


def _keys(uid: int, now: float | None = None):
    t = datetime.fromtimestamp(now if now is not None else time.time(), timezone.utc)
    day, minute = t.strftime("%Y-%m-%d"), t.strftime("%Y-%m-%dT%H:%M")
    return f"{TAG}user:{day}", f"{TAG}day:{day}", f"{TAG}min:{minute}", day


def reserve(uid: int, now: float | None = None) -> str | None:
    """Take one call from today's budget. None if allowed, else why not: "off", "user" or "busy"."""
    if not enabled():
        return "off"
    mine, everyone, minute, day = _keys(uid, now)
    with conn() as c:
        owner = str(uid) == os.getenv("ADMIN_CHAT_ID", "").strip()     # the owner tests a lot
        if not owner and _count(c, uid, mine) >= _limit("ANIME_PER_USER", 40):
            return "user"
        if (_count(c, -1, everyone) >= _limit("ANIME_DAILY_LIMIT", 300)
                or _count(c, -1, minute) >= _limit("ANIME_MINUTE_LIMIT", 60)):
            return "busy"
        _bump(c, uid, mine)
        _bump(c, -1, everyone)
        _bump(c, -1, minute)
        c.execute("DELETE FROM counters WHERE user_id=-1 AND key LIKE ? AND key < ?",
                  (f"{TAG}min:%", f"{TAG}min:{day}"))
    return None


def _close_day() -> None:
    _, everyone, _, _ = _keys(0)
    with conn() as c:
        c.execute("""INSERT INTO counters(user_id, key, value) VALUES (-1,?,?)
                     ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value""",
                  (everyone, _limit("ANIME_DAILY_LIMIT", 300)))


def used_today() -> tuple[int, int]:
    _, everyone, _, _ = _keys(0)
    with conn() as c:
        return _count(c, -1, everyone), _limit("ANIME_DAILY_LIMIT", 300)


def _tally(kind: str) -> None:
    """Count a tap the cache answered ("hit") or that needed Nadeshiko ("miss")."""
    day = _keys(0)[3]
    with conn() as c:
        _bump(c, -1, f"{TAG}{kind}:{day}")


def cache_today() -> tuple[int, int]:
    """(taps answered from the cache, taps that needed a call) today, for /admin."""
    day = _keys(0)[3]
    with conn() as c:
        return _count(c, -1, f"{TAG}hit:{day}"), _count(c, -1, f"{TAG}miss:{day}")


# ── cache ──────────────────────────────────────────────────────────────────────
def _ck(term: str) -> str:
    # v4: forgets the empty answers kept while every search was failing (Dec 18, take=40)
    return hashlib.sha256(("v4\x1f" + term).encode()).hexdigest()[:40]


def _stored(term: str, now: float | None = None) -> tuple[list, bool] | None:
    """The cached lines for a term and whether they are still fresh, or None if never asked."""
    now = now if now is not None else time.time()
    with conn() as c:
        row = c.execute("SELECT data, at FROM anime_cache WHERE key=?", (_ck(term),)).fetchone()
    if not row:
        return None
    items = json.loads(row[0])
    if items and not _limit("ANIME_CACHE_DAYS", 0):
        return items, True                       # found lines are kept for good (Matin, Dec 18)
    ttl = (_limit("ANIME_CACHE_DAYS", 0) * 86400 if items
           else _limit("ANIME_EMPTY_HOURS", 720) * 3600)
    return items, now - float(row[1]) < ttl


def cached(term: str, now: float | None = None) -> list | None:
    """Fresh cached lines for a term, or None."""
    got = _stored(term, now)
    return got[0] if got and got[1] else None


def remember(term: str, items: list) -> None:
    with conn() as c:
        c.execute("""INSERT INTO anime_cache(key, data, at) VALUES (?,?,?)
                     ON CONFLICT(key) DO UPDATE SET data=excluded.data, at=excluded.at""",
                  (_ck(term), json.dumps(items, ensure_ascii=False), time.time()))


# ── the call ───────────────────────────────────────────────────────────────────
def _post(body: dict) -> dict | None:
    """One search call. Returns the JSON answer, or None on any problem (kept for /admin)."""
    req = urllib.request.Request(API, data=json.dumps(body).encode(), headers={
        "Content-Type": "application/json", "Accept": "application/json",
        "Authorization": "Bearer " + _key(),
        "User-Agent": "NihongoVocabBot/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            data = json.loads(r.read())
        _note_error(None)
        return data
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
        status = getattr(e, "code", None)
        detail = ""
        try:                                # RFC 7807 body: code, title, detail, errors
            p = json.loads(e.read()) if hasattr(e, "read") else {}
            detail = " ".join(str(x) for x in (p.get("code"), p.get("detail") or p.get("title"),
                                               json.dumps(p["errors"], ensure_ascii=False) if p.get("errors") else None) if x)
        except Exception:
            detail = str(getattr(e, "reason", "") or type(e).__name__)
        if status == 429:                   # over their rate limit or monthly quota: stop for today
            _close_day()
        log.warning("nadeshiko call failed: %s %s", status, detail[:300])
        _note_error(status, detail)
        return None


ERR_KEY = "_last_error"                     # a row of anime_cache (word keys are 40 hex characters)


def _note_error(status, detail: str = "") -> None:
    """Keep the last failure for /admin; a success clears it."""
    with conn() as c:
        if status is None and detail == "":
            c.execute("DELETE FROM anime_cache WHERE key=?", (ERR_KEY,))
            return
        c.execute("""INSERT INTO anime_cache(key, data, at) VALUES (?,?,?)
                     ON CONFLICT(key) DO UPDATE SET data=excluded.data, at=excluded.at""",
                  (ERR_KEY, json.dumps({"status": status, "detail": (detail or "")[:300]}, ensure_ascii=False),
                   time.time()))


def last_error() -> dict | None:
    with conn() as c:
        row = c.execute("SELECT data, at FROM anime_cache WHERE key=?", (ERR_KEY,)).fetchone()
    return {**json.loads(row[0]), "at": float(row[1])} if row else None


def _parts(highlight: str, content: str) -> list[list]:
    """'<mark>彼女</mark>に会いたい' → [['彼女', 1], ['に会いたい', 0]]. Never passes HTML on."""
    if not highlight or "<mark>" not in highlight:
        return [[content, 0]] if content else []
    out = []
    for i, piece in enumerate(re.split(r"</?mark>", highlight)):
        piece = re.sub(r"<[^>]*>", "", piece)
        if piece:
            out.append([piece, i % 2])
    return out


def _mark_ranges(highlight: str) -> list[tuple[int, int]]:
    """Character ranges of the plain text that <mark> wrapped."""
    out, pos, start = [], 0, None
    for piece in re.split(r"(</?mark>)", highlight or ""):
        if piece == "<mark>":
            start = pos
        elif piece == "</mark>":
            if start is not None:
                out.append((start, pos))
            start = None
        else:
            pos += len(re.sub(r"<[^>]*>", "", piece))
    return out


def _ruby(content: str, highlight: str, tokens, base: str = "") -> list[list]:
    """The line as [text, marked, reading] pieces, readings over kanji only (from Nadeshiko's tokens).
    Falls back to _parts (no readings) when the tokens don't line up with the text. When the answer
    has no <mark>, tokens whose dictionary form is the word (行きたい → 行く) are marked."""
    marks = _mark_ranges(highlight) if highlight and "<mark>" in highlight else []
    if not marks and base and isinstance(tokens, list):
        marks = [(int(t["b"]), int(t["e"])) for t in tokens
                 if isinstance(t, dict) and t.get("d") == base and "b" in t and "e" in t]
        if marks and not any(t.get("f") for t in tokens if isinstance(t, dict)):
            highlight = content[:marks[0][0]] + "<mark>" + content[marks[0][0]:marks[0][1]] + "</mark>" + content[marks[0][1]:]
    hit = lambda b, e: int(any(b < me and e > mb for mb, me in marks))
    if not isinstance(tokens, list) or not tokens:
        return [[t, m, ""] for t, m in _parts(highlight, content)]
    out, pos = [], 0
    try:
        for tok in sorted(tokens, key=lambda t: t["b"]):
            b, e = int(tok["b"]), int(tok["e"])
            if b < pos or e > len(content) or b > e:
                raise ValueError("overlap")
            if b > pos:
                out.append([content[pos:b], hit(pos, b), ""])
            pieces = tok.get("f") or [{"t": content[b:e]}]
            if "".join(str(p.get("t", "")) for p in pieces) != content[b:e]:
                pieces = [{"t": content[b:e]}]
            m = hit(b, e)
            for p in pieces:
                r = str(p.get("r") or "")
                out.append([str(p["t"]), m, r if _KANJI.search(str(p["t"])) else ""])
            pos = e
        if pos < len(content):
            out.append([content[pos:], hit(pos, len(content)), ""])
    except (KeyError, TypeError, ValueError):
        return [[t, m, ""] for t, m in _parts(highlight, content)]
    # join neighbours that have no reading and the same mark, so the app draws fewer spans
    joined = []
    for t, m, r in out:
        if joined and not r and not joined[-1][2] and joined[-1][1] == m:
            joined[-1][0] += t
        elif t:
            joined.append([t, m, r])
    return joined


def _https(url) -> str:
    return url if isinstance(url, str) and url.startswith("https://") else ""


def _clean(data: dict, term: str = "") -> list[dict]:
    """Keep SAFE lines with Japanese text, best first: one per show, then (if there are
    fewer shows than KEEP) second lines from shows already used. At most KEEP."""
    media = ((data or {}).get("includes") or {}).get("media") or {}
    items, extra, seen = [], [], set()
    for s in (data or {}).get("segments") or []:
        if not isinstance(s, dict) or str(s.get("contentRating") or "").upper() != "SAFE":
            continue
        if str(s.get("status") or "ACTIVE").upper() != "ACTIVE":
            continue
        ja = (s.get("textJa") or {}).get("content") or ""
        mid = s.get("mediaPublicId") or ""
        if not ja:
            continue
        again = mid in seen
        if again and len(items) + len(extra) >= KEEP:
            continue
        seen.add(mid)
        m = media.get(mid) or {}
        urls = s.get("urls") or {}
        en = s.get("textEn") or {}
        (extra if again else items).append({
            "id":      str(s.get("publicId") or ""),
            "ja":      _ruby(ja, (s.get("textJa") or {}).get("highlight") or "", (s.get("textJa") or {}).get("tokens"), term),
            "en":      (en.get("content") or "")[:300],
            "en_mt":   bool(en.get("isMachineTranslated")),
            "image":   _https(urls.get("imageUrl")),
            "audio":   _https(urls.get("audioUrl")),
            "show":    (m.get("nameEn") or m.get("nameRomaji") or m.get("nameJa") or "")[:80],
            "show_ja": (m.get("nameJa") or "")[:80],
            "episode": s.get("episode") or 0,
        })
        if len(items) >= KEEP:
            break
    return (items + extra)[:KEEP]


def request_body(term: str) -> dict:
    return {
        "query": {"search": term, "matchMode": "WORD"},
        "take": TAKE,
        # easiest full sentences first: right for learners
        "sort": {"mode": "DIFFICULTY_ASC"},
        "filters": {
            "category": ["ANIME"],
            "contentRating": ["SAFE"],
            "languages": [],                       # match the Japanese only, not the translations
            "segmentLengthChars": {"min": 3, "max": 40},
        },
        "include": ["media"],
    }


def simple_body(term: str) -> dict:
    """The fallback when Nadeshiko refuses the full request: only what we cannot do without."""
    return {"query": {"search": term}, "take": TAKE,
            "filters": {"category": ["ANIME"], "contentRating": ["SAFE"]}, "include": ["media"]}


_KANA_END = re.compile(r"[\u3040-\u309f]+$")


def _ensure_mark(ja: list, word: dict) -> list:
    """Make sure the line marks the word, for lines saved without a mark: the word as written, its
    reading, or its kanji stem for conjugated forms (行く → 行 in 行きたい). Ruby pieces stay whole."""
    if not ja or any(p[1] for p in ja):
        return ja
    text = "".join(p[0] for p in ja)
    cands = []
    for raw in (term_of(word) or "", word.get("kanji") or "", word.get("reading") or ""):
        for c in (raw, _KANA_END.sub("", raw)):
            if c and (len(c) >= 2 or _KANJI.search(c)) and c not in cands:
                cands.append(c)
    for c in cands:                                  # the fullest form first
        b = text.find(c)
        if b >= 0:
            e = b + len(c)
            break
    else:
        return ja
    out, pos = [], 0
    for t, _, r in ja:
        s0, s1 = pos, pos + len(t)
        pos = s1
        if s1 <= b or s0 >= e:
            out.append([t, 0, r])
        elif r:                                      # a ruby piece: mark it whole
            out.append([t, 1, r])
        else:
            i, j = max(b, s0) - s0, min(e, s1) - s0
            out += [x for x in ([t[:i], 0, ""], [t[i:j], 1, ""], [t[j:], 0, ""]) if x[0]]
    return out


def lines_for(uid: int, word: dict, peek: bool = False) -> dict:
    """_lines_for, with the word marked in every line (also in lines saved before that was done)."""
    out = _lines_for(uid, word, peek)
    if out.get("items"):
        out["items"] = [{**it, "ja": _ensure_mark(it.get("ja") or [], word)} for it in out["items"]]
    return out


def _lines_for(uid: int, word: dict, peek: bool = False) -> dict:
    """What the app shows for a word: {on, term, link, items, why}.
    peek: answer from the cache only (fresh or old), never call Nadeshiko and count nothing;
    why "empty" means the word was searched lately and has no lines (the app hides its button)."""
    term = term_of(word)
    out = {"on": enabled(), "term": term, "link": site_link(term or word.get("kanji")), "items": []}
    if not term:
        return {**out, "why": "none"}
    got = _stored(term)
    if peek:
        if got and got[0]:
            return {**out, "items": got[0][:SHOW]}
        return {**out, "why": "empty" if got and got[1] else "peek"}   # empty: searched lately, no lines
    if got and got[1]:
        _tally("hit")
        return {**out, "items": got[0][:SHOW]}
    stale = got[0] if got and got[0] else None   # an old answer beats an empty sheet
    why = reserve(uid)
    if why:
        if stale and why != "off":
            _tally("hit")
            return {**out, "items": stale[:SHOW]}
        return {**out, "why": why}
    _tally("miss")
    data = _post(request_body(term))
    if data is None and (last_error() or {}).get("status") in (400, 403, 422) and not reserve(uid):
        data = _post(simple_body(term))     # a filter our key may not use: try the plain search
    if data is None:
        return {**out, "items": stale[:SHOW]} if stale else {**out, "why": "error"}
    items = _clean(data, term)
    if items or not stale:                 # never swap good lines for an empty answer
        remember(term, items)
    return {**out, "items": (items or stale or [])[:SHOW]}


def scene(word: dict, scene_id: str) -> dict | None:
    """One cached line of a word, by its id (the plain translation only works on lines we keep)."""
    term = term_of(word)
    got = _stored(term) if term else None
    for it in (got[0] if got else []):
        if it.get("id") and it["id"] == scene_id:
            return it
    return None


def scene_text(item: dict) -> str:
    return "".join(str(p[0]) for p in item.get("ja") or [])


# ── background fill ────────────────────────────────────────────────────────────
def _refresh_days() -> int:
    """The fill re-asks answers older than this many days; 0 (default) never: answers are kept."""
    return _limit("ANIME_REFRESH_DAYS", 0)


def _all_terms() -> list[str]:
    """Every searchable term, in fill order, without repeats."""
    import it_japanese
    import vocab
    by = {lv: [] for lv in vocab.LEVELS}
    for w in vocab.WORDS:
        by.setdefault(w.get("level"), []).append(w)
    it = ([{"kanji": v["term"], "reading": v.get("reading") or ""} for v in it_japanese.VOCAB.values()]
          + [{"kanji": e["phrase"], "reading": e.get("reading") or ""} for e in it_japanese.EXPR.values()])
    out, seen = [], set()
    for group in (by.get("N5", []), by.get("N4", []), it, by.get("N3", []), by.get("N2", []), by.get("N1", [])):
        for w in group:
            t = term_of(w)
            if t and t not in seen:
                seen.add(t)
                out.append(t)
    return out


def _fill_queue(now: float | None = None) -> tuple[list[str], int, int]:
    """(terms to ask next, terms with an answer, all terms): never-asked first, then (only with
    ANIME_REFRESH_DAYS) answers older than that, oldest first."""
    now = now if now is not None else time.time()
    terms = _all_terms()
    with conn() as c:
        at = {k: float(a) for k, a in c.execute("SELECT key, at FROM anime_cache").fetchall()}
    missing, old = [], []
    for t in terms:
        a = at.get(_ck(t))
        if a is None:
            missing.append(t)
        elif _refresh_days() and now - a > _refresh_days() * 86400:
            old.append((a, t))
    return missing + [t for _, t in sorted(old)], len(terms) - len(missing), len(terms)


def _fill_reserve(now: float | None = None) -> bool:
    """Take one fill call: inside ANIME_FILL_DAILY, the minute cap, and leaving ANIME_FILL_ROOM
    of today's ANIME_DAILY_LIMIT for live taps."""
    _, everyone, minute, day = _keys(0, now)
    fill = f"{TAG}fill:{day}"
    with conn() as c:
        if (_count(c, -1, fill) >= _limit("ANIME_FILL_DAILY", 200)
                or _count(c, -1, everyone) >= _limit("ANIME_DAILY_LIMIT", 300) - _limit("ANIME_FILL_ROOM", 100)
                or _count(c, -1, minute) >= _limit("ANIME_MINUTE_LIMIT", 60)):
            return False
        for k in (fill, everyone, minute):
            _bump(c, -1, k)
    return True


def fill(batch: int | None = None, seconds: float = 7.0) -> dict:
    """One background run: ask Nadeshiko about up to `batch` words that need it. Stops early on
    any failure (Nadeshiko down, quota) or when the time is nearly up (Vercel stops at 10 s)."""
    if not enabled():
        return {"asked": 0, "why": "off"}
    batch = batch if batch is not None else _limit("ANIME_FILL_BATCH", 6)
    start = time.monotonic()
    queue, done, total = _fill_queue()
    asked = found = 0
    why = "done" if not queue else None
    for term in queue[:batch]:
        if time.monotonic() - start > seconds:
            why = "time"
            break
        if not _fill_reserve():
            why = "budget"
            break
        asked += 1
        data = _post(request_body(term))
        if data is None and (last_error() or {}).get("status") in (400, 403, 422) and _fill_reserve():
            data = _post(simple_body(term))
        if data is None:
            why = "error"
            break
        items = _clean(data, term)
        got = _stored(term)
        if items or not (got and got[0]):          # never swap good lines for an empty answer
            remember(term, items)
        elif got:
            remember(term, got[0])                 # still mark it as asked today
        found += bool(items)
        if got is None:
            done += 1
    return {"asked": asked, "found": found, "done": done, "total": total, "why": why or "batch"}


def fill_progress() -> tuple[int, int]:
    """(terms with an answer, all searchable terms), for /admin."""
    _, done, total = _fill_queue()
    return done, total
