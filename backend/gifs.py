"""Cat GIFs for the quiz results screen, from the GIPHY API.

The server keeps a stock of 300+ "win" cats (dancing, happy, celebrating) and
300+ "lose" cats (crying, angry, grumpy, sad) in the gif_stock table. It is
filled the first time it is needed (all searches in parallel, ~1-2 s) and
refreshed once a day: by the Vercel cron job (/cats/refresh) and, as a backup,
in the background when a request finds the stock old. Requests never wait for
GIPHY except the very first one. The app asks for a few random picks while the quiz is running and
preloads them, so the cat is already there when the results appear.

Set GIPHY_API_KEY in the hosting settings. Without it, /cats returns empty lists
and the app falls back to its own GIFs. Only rating "g" GIFs are used."""
import json
import logging
import os
import random
import threading
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import userdb

log = logging.getLogger("gifs")

QUERIES = {
    "win": ["cat dance", "dancing kitten", "happy cat", "cat celebrate", "cat party",
            "excited cat", "cat yay", "cat vibing", "cat jumping happy", "cute kitten happy"],
    "lose": ["sad cat", "crying cat", "angry cat", "grumpy cat", "cat disappointed",
             "cat facepalm", "cat no", "cat sigh", "upset kitten", "cat shocked"],
}
TARGET = 320            # GIFs to keep per category
PER_CALL = 50           # GIPHY's maximum page size
MAX_AGE = 24 * 3600     # refresh once a day
SEARCH_URL = "https://api.giphy.com/v1/gifs/search"

RETRY_AFTER = 15 * 60   # a free GIPHY key allows ~100 calls an hour: don't retry sooner than this
_refreshing = set()
_last_try = {}
_lock = threading.Lock()


def api_key() -> str:
    return os.getenv("GIPHY_API_KEY", "").strip()


def _search(q: str, offset: int = 0) -> list[dict]:
    params = urllib.parse.urlencode({"api_key": api_key(), "q": q, "limit": PER_CALL, "offset": offset,
                                     "rating": "g", "lang": "en", "bundle": "messaging_non_clips"})
    with urllib.request.urlopen(f"{SEARCH_URL}?{params}", timeout=8) as r:
        return json.load(r).get("data", [])


def _slim(g: dict) -> dict | None:
    """Keep only what the app needs: a ~200px-wide WebP (small, fast) with a GIF fallback."""
    img = (g.get("images") or {}).get("fixed_width") or {}
    if not img.get("webp") and not img.get("url"):
        return None
    return {"id": g["id"], "webp": img.get("webp") or img.get("url"), "gif": img.get("url") or img.get("webp"),
            "w": int(img.get("width") or 200), "h": int(img.get("height") or 200),
            "title": (g.get("title") or "").replace(" GIF", "").strip()[:80], "page": g.get("url", "")}


def fetch(kind: str) -> list[dict]:
    """Collect up to TARGET distinct GIFs for one category. All searches run at once (~1-2 s)."""
    jobs = [(q, off) for off in (0, PER_CALL) for q in QUERIES[kind]]

    def one(job):
        try:
            return _search(*job)
        except Exception as e:      # one failed search shouldn't spoil the rest
            log.warning("GIPHY search %r failed: %s", job, e)
            return []

    with ThreadPoolExecutor(max_workers=10) as ex:
        pages = list(ex.map(one, jobs))
    seen, out = set(), []
    for page in pages:              # page order = query order, so the best matches come first
        for g in page:
            item = _slim(g)
            if item and item["id"] not in seen:
                seen.add(item["id"])
                out.append(item)
    return out[:TARGET]


def _load(kind: str) -> tuple[list[dict], float]:
    with userdb.conn() as c:
        row = c.execute("SELECT data, fetched FROM gif_stock WHERE kind=?", (kind,)).fetchone()
    return (json.loads(row["data"]), row["fetched"]) if row else ([], 0.0)


def _save(kind: str, items: list[dict]):
    with userdb._lock, userdb.conn() as c:
        c.execute("INSERT INTO gif_stock (kind, data, fetched) VALUES (?, ?, ?) "
                  "ON CONFLICT (kind) DO UPDATE SET data=excluded.data, fetched=excluded.fetched",
                  (kind, json.dumps(items), time.time()))


def refresh(kind: str) -> list[dict]:
    items = fetch(kind)
    if items:                        # never replace a good stock with an empty one
        _save(kind, items)
    return items


def _refresh_in_background(kind: str):
    with _lock:
        if kind in _refreshing or time.time() - _last_try.get(kind, 0) < RETRY_AFTER:
            return
        _refreshing.add(kind)
        _last_try[kind] = time.time()

    def run():
        try:
            refresh(kind)
        finally:
            with _lock:
                _refreshing.discard(kind)
    threading.Thread(target=run, daemon=True).start()


def stock(kind: str) -> list[dict]:
    if not api_key():
        return []
    items, fetched = _load(kind)
    if not items:                                    # first use: fill it now (all searches in parallel)
        with _lock:
            _last_try[kind] = time.time()
        items = refresh(kind)
    elif time.time() - fetched > MAX_AGE or len(items) < TARGET // 2:
        _refresh_in_background(kind)                 # serve today's stock, fetch tomorrow's
    return items


def pick(kind: str, n: int = 3, avoid: set = frozenset()) -> list[dict]:
    items = stock(kind)
    pool = [g for g in items if g["id"] not in avoid] or items
    return random.sample(pool, min(n, len(pool)))
