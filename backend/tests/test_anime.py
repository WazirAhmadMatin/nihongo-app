""""See it in anime" (Nadeshiko): key off → link only, SAFE-only filter, cache, caps, no HTML passed on.
Nadeshiko is never called: anime._post is replaced by a fake."""
import json
import time

import pytest

import anime, userdb
from vocab import BY_ID, WORDS


def seg(i, media="m1", rating="SAFE", hl="<mark>猫</mark>がいる"):
    return {"publicId": f"s{i}", "status": "ACTIVE", "contentRating": rating, "episode": 3,
            "mediaPublicId": media,
            "textJa": {"content": hl.replace("<mark>", "").replace("</mark>", ""), "highlight": hl},
            "textEn": {"content": "There is a cat", "isMachineTranslated": False},
            "urls": {"imageUrl": f"https://cdn.example/{i}.webp", "audioUrl": f"https://cdn.example/{i}.mp3",
                     "videoUrl": "https://cdn.example/v.mp4"}}


ANSWER = {
    "segments": [seg(1, "m1"), seg(2, "m1"), seg(3, "m2", "EXPLICIT"), seg(4, "m3", "SUGGESTIVE"),
                 seg(5, "m4", hl="<mark>猫</mark><script>x</script>"), seg(6, "m5"), seg(7, "m6"), seg(8, "m7")],
    "includes": {"media": {"m1": {"nameEn": "Cat Show", "nameJa": "ねこ"}}},
    "pagination": {},
}


@pytest.fixture
def nade(monkeypatch):
    calls = []

    def fake(body):
        calls.append(body)
        return json.loads(json.dumps(ANSWER))
    monkeypatch.setenv("NADESHIKO_API_KEY", "test-key")
    for k in ("ANIME_DAILY_LIMIT", "ANIME_MINUTE_LIMIT", "ANIME_PER_USER"):
        monkeypatch.setenv(k, "100000")
    monkeypatch.setattr(anime, "_post", fake)
    with userdb.conn() as c:
        c.execute("DELETE FROM counters WHERE key LIKE ?", ("anime:%",))
        c.execute("DELETE FROM anime_cache")
    return calls


def a_word():
    return next(w for w in WORDS if w["kanji"] == "猫") if any(w["kanji"] == "猫" for w in WORDS) else WORDS[0]


def test_terms():
    t = anime.term_of
    assert t({"kanji": "〜さん"}) == "さん"
    assert t({"kanji": "(お)さけ"}) == "おさけ"
    assert t({"kanji": "カレー(ライス)"}) == "カレー"
    assert t({"kanji": "スマホ／スマートフォン"}) == "スマホ"
    assert t({"kanji": "〜つ", "reading": "つ"}) is None
    assert t({"kanji": "ATM", "reading": "エーティーエム"}) == "エーティーエム"
    assert t({"kanji": "日"}) == "日"
    assert anime.site_link("猫").startswith("https://nadeshiko.co/en/search/%E7%8C%AB")


def test_off_without_key(client, user, monkeypatch):
    monkeypatch.delenv("NADESHIKO_API_KEY", raising=False)
    monkeypatch.delenv("ANIME_KEY", raising=False)
    called = []
    monkeypatch.setattr(anime, "_post", lambda b: called.append(b))
    _, h = user
    w = a_word()
    r = client.get(f"/anime/{w['id']}", headers=h).json()
    assert r["on"] is False and r["items"] == [] and r["why"] == "off"
    assert r["link"].startswith("https://nadeshiko.co/en/search/")
    assert called == []


def test_unknown_word(client, user, nade):
    _, h = user
    assert client.get("/anime/nope", headers=h).status_code == 404


def test_safe_only_one_per_show_and_cached(client, user, nade):
    _, h = user
    w = a_word()
    r = client.get(f"/anime/{w['id']}", headers=h).json()
    body = nade[0]
    assert body["filters"]["contentRating"] == ["SAFE"] and body["filters"]["category"] == ["ANIME"]
    assert body["query"]["search"] == anime.term_of(w)
    items = r["items"]
    assert len(items) == anime.SHOW
    assert [i["id"] for i in items] == ["s1", "s5", "s6", "s7"]   # s2 same show, s3/s4 not SAFE
    assert items[0]["show"] == "Cat Show" and items[0]["episode"] == 3
    assert items[0]["ja"] == [["猫", 1, ""], ["がいる", 0, ""]]
    assert all("<" not in p[0] for i in items for p in i["ja"])   # HTML never passed on
    assert items[0]["image"].startswith("https://") and "video" not in items[0]
    # second ask (any user) is served from the cache
    r2 = client.get(f"/anime/{w['id']}", headers=h).json()
    assert r2["items"] == items and len(nade) == 1


def test_caps(client, user, nade, monkeypatch):
    _, h = user
    monkeypatch.setenv("ANIME_DAILY_LIMIT", "1")
    ws = [w for w in WORDS if w["level"] == "N5" and anime.term_of(w)][:3]
    assert client.get(f"/anime/{ws[0]['id']}", headers=h).json()["items"]
    r = client.get(f"/anime/{ws[1]['id']}", headers=h).json()
    assert r["items"] == [] and r["why"] == "busy" and len(nade) == 1
    assert anime.used_today() == (1, 1)


def test_per_user_cap(client, user, nade, monkeypatch):
    _, h = user
    monkeypatch.setenv("ANIME_PER_USER", "1")
    ws = [w for w in WORDS if w["level"] == "N5" and anime.term_of(w)][3:5]
    assert client.get(f"/anime/{ws[0]['id']}", headers=h).json()["items"]
    assert client.get(f"/anime/{ws[1]['id']}", headers=h).json()["why"] == "user"


def test_error_is_not_cached(client, user, nade, monkeypatch):
    monkeypatch.setattr(anime, "_post", lambda b: None)
    _, h = user
    w = a_word()
    r = client.get(f"/anime/{w['id']}", headers=h).json()
    assert r["items"] == [] and r["why"] == "error"
    assert anime.cached(anime.term_of(w)) is None


def test_empty_result_kept_thirty_days(nade):
    anime.remember("ぬぬぬ", [])
    import time
    assert anime.cached("ぬぬぬ", now=time.time() + 29 * 86400) == []
    assert anime.cached("ぬぬぬ", now=time.time() + 31 * 86400) is None


def test_one_call_keeps_more_lines_than_shown(client, user, nade):
    _, h = user
    w = a_word()
    r = client.get(f"/anime/{w['id']}", headers=h).json()
    assert len(r["items"]) == anime.SHOW and nade[0]["take"] == anime.TAKE
    assert anime.TAKE <= 12 and anime.simple_body("猫")["take"] <= 12   # Nadeshiko refused take=40 (Dec 18)
    kept = anime.cached(anime.term_of(w))
    # one per show first, then a second line from a show already used (s2, same show as s1)
    assert [i["id"] for i in kept] == ["s1", "s5", "s6", "s7", "s8", "s2"]


def _expire(term):
    with userdb.conn() as c:
        c.execute("UPDATE anime_cache SET at=? WHERE key=?", (0.0, anime._ck(term)))


def test_old_lines_shown_when_no_call_can_be_made(client, user, nade, monkeypatch):
    _, h = user
    monkeypatch.setenv("ANIME_CACHE_DAYS", "60")               # lines may go stale only with this set
    w = a_word()
    first = client.get(f"/anime/{w['id']}", headers=h).json()["items"]
    _expire(anime.term_of(w))
    monkeypatch.setenv("ANIME_DAILY_LIMIT", "1")              # budget used up by the first call
    r = client.get(f"/anime/{w['id']}", headers=h).json()
    assert r["items"] == first and "why" not in r and len(nade) == 1
    monkeypatch.setenv("ANIME_DAILY_LIMIT", "100")
    monkeypatch.setattr(anime, "_post", lambda b: None)        # Nadeshiko down
    assert client.get(f"/anime/{w['id']}", headers=h).json()["items"] == first


def test_empty_answer_never_replaces_good_lines(client, user, nade, monkeypatch):
    _, h = user
    monkeypatch.setenv("ANIME_CACHE_DAYS", "60")               # lines may go stale only with this set
    w = a_word()
    first = client.get(f"/anime/{w['id']}", headers=h).json()["items"]
    _expire(anime.term_of(w))
    monkeypatch.setattr(anime, "_post", lambda b: {"segments": []})
    assert client.get(f"/anime/{w['id']}", headers=h).json()["items"] == first


def test_admin_shows_cache_hits(client, user, nade):
    import bot
    _, h = user
    w = a_word()
    for _ in range(4):
        client.get(f"/anime/{w['id']}", headers=h)
    assert anime.cache_today() == (3, 1)
    assert "cache answered 75% (3 of 4 taps)" in bot._anime_line()


def test_anime_key_name(monkeypatch):
    monkeypatch.delenv("NADESHIKO_API_KEY", raising=False)
    monkeypatch.setenv("ANIME_KEY", " k2 ")
    assert anime.enabled() and anime._key() == "k2"


def test_refused_request_falls_back_and_is_shown_in_admin(client, user, nade, monkeypatch):
    """A 403 on the full request (a filter our key may not use) → one plain search; /admin shows the error."""
    bodies = []

    def fake(body):
        bodies.append(body)
        if len(bodies) == 1:
            anime._note_error(403, "FORBIDDEN filter not allowed")
            return None
        anime._note_error(None)
        return json.loads(json.dumps(ANSWER))
    monkeypatch.setattr(anime, "_post", fake)
    _, h = user
    w = a_word()
    r = client.get(f"/anime/{w['id']}", headers=h).json()
    assert r["items"] and len(bodies) == 2
    assert bodies[1] == anime.simple_body(anime.term_of(w))
    assert "status" not in bodies[0]["filters"]
    assert anime.last_error() is None


def test_admin_line_shows_last_error(nade):
    import bot
    anime._note_error(401, "AUTH_CREDENTIALS_INVALID bad <key>")
    line = bot._anime_line()
    assert "401" in line and "AUTH_CREDENTIALS_INVALID" in line and "&lt;key&gt;" in line


def test_lowercase_rating_is_read():
    data = {"segments": [{**seg(1), "contentRating": "safe", "status": "active"}], "includes": {}}
    assert len(anime._clean(data)) == 1


def test_readings_from_tokens():
    content = "猫が食べた"
    toks = [{"s": "猫", "b": 0, "e": 1, "f": [{"t": "猫", "r": "ねこ"}]},
            {"s": "が", "b": 1, "e": 2},
            {"s": "食べた", "b": 2, "e": 5, "f": [{"t": "食", "r": "た"}, {"t": "べた"}]}]
    out = anime._ruby(content, "<mark>猫</mark>が食べた", toks)
    assert out == [["猫", 1, "ねこ"], ["が", 0, ""], ["食", 0, "た"], ["べた", 0, ""]]
    # tokens that don't match the text: no readings, still marked
    bad = [{"s": "x", "b": 0, "e": 9}]
    assert anime._ruby(content, "<mark>猫</mark>が食べた", bad) == [["猫", 1, ""], ["が食べた", 0, ""]]
    # kana pieces never get a reading
    assert anime._ruby("ねこ", "", [{"b": 0, "e": 2, "f": [{"t": "ねこ", "r": "ねこ"}]}]) == [["ねこ", 0, ""]]


def test_peek_never_calls_nadeshiko(client, user, nade):
    _, h = user
    w = a_word()
    r = client.get(f"/anime/{w['id']}?peek=1", headers=h)
    assert r.json()["why"] == "peek" and r.json()["items"] == [] and not nade
    assert "max-age" not in r.headers.get("cache-control", "")
    full = client.get(f"/anime/{w['id']}", headers=h)
    assert full.headers["cache-control"] == "private, max-age=86400"
    r = client.get(f"/anime/{w['id']}?peek=1", headers=h).json()
    assert r["items"] == full.json()["items"] and len(nade) == 1
    assert anime.cache_today() == (0, 1)             # a peek is not a tap


def test_peek_says_empty_for_words_with_no_lines(client, user, nade, monkeypatch):
    _, h = user
    w = a_word()
    anime.remember(anime.term_of(w), [])
    assert client.get(f"/anime/{w['id']}?peek=1", headers=h).json()["why"] == "empty"


def test_it_anime_owner_only(client, user, nade, monkeypatch):
    import it_japanese
    uid, h = user
    vid = next(iter(it_japanese.VOCAB))
    eid = next(iter(it_japanese.EXPR))
    monkeypatch.setenv("ADMIN_CHAT_ID", "1")
    monkeypatch.setenv("IT_USERS", "")
    assert client.get(f"/it/anime/{vid}", headers=h).status_code == 404 and not nade
    monkeypatch.setenv("IT_USERS", str(uid))
    r = client.get(f"/it/anime/{vid}", headers=h).json()
    assert r["items"] and nade[0]["query"]["search"] == it_japanese.VOCAB[vid]["term"]
    assert client.get(f"/it/anime/{eid}?peek=1", headers=h).json()["why"] == "peek"
    assert client.get("/it/anime/nope", headers=h).status_code == 404


def test_owner_has_no_per_user_cap(client, user, nade, monkeypatch):
    uid, h = user
    monkeypatch.setenv("ANIME_PER_USER", "1")
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid))
    ws = [w for w in WORDS if w["level"] == "N5" and anime.term_of(w)][5:7]
    assert client.get(f"/anime/{ws[0]['id']}", headers=h).json()["items"]
    assert client.get(f"/anime/{ws[1]['id']}", headers=h).json()["items"]


# ── background fill ─────────────────────────────────────────────────────────────
def test_fill_asks_unasked_words_first_n5_first(nade, monkeypatch):
    monkeypatch.setenv("ANIME_FILL_BATCH", "3")
    r = anime.fill()
    assert r["asked"] == 3 and r["found"] == 3 and r["why"] == "batch"
    first = anime._all_terms()[:3]
    assert [b["query"]["search"] for b in nade] == first
    n5 = {anime.term_of(w) for w in WORDS if w["level"] == "N5"}
    assert set(first) <= n5
    assert all(anime.cached(t) for t in first)
    r2 = anime.fill()                                   # the next run moves on
    assert [b["query"]["search"] for b in nade[3:]] == anime._all_terms()[3:6]
    assert r2["done"] == 6 and anime.fill_progress()[0] == 6


def test_fill_skips_words_already_cached_and_leaves_room_for_taps(nade, monkeypatch):
    t0 = anime._all_terms()[0]
    anime.remember(t0, [])                              # asked before (no lines): not asked again
    monkeypatch.setenv("ANIME_FILL_BATCH", "50")
    monkeypatch.setenv("ANIME_DAILY_LIMIT", "10")
    monkeypatch.setenv("ANIME_FILL_ROOM", "4")
    r = anime.fill()
    assert r["asked"] == 6 and r["why"] == "budget"     # stops 4 calls short of the day's 10
    assert t0 not in [b["query"]["search"] for b in nade]
    assert anime.used_today()[0] == 6


def test_fill_daily_cap_and_stop_on_error(nade, monkeypatch):
    monkeypatch.setenv("ANIME_FILL_DAILY", "2")
    assert anime.fill(batch=10)["asked"] == 2
    assert anime.fill(batch=10)["why"] == "budget"
    monkeypatch.setenv("ANIME_FILL_DAILY", "100")
    monkeypatch.setattr(anime, "_post", lambda b: None)
    r = anime.fill(batch=10)
    assert r["asked"] == 1 and r["why"] == "error"


def test_fill_refreshes_old_answers_only_when_asked_to(nade, monkeypatch):
    terms = anime._all_terms()
    old = time.time() - 91 * 86400
    with userdb.conn() as c:
        for i, t in enumerate(terms):
            c.execute("INSERT INTO anime_cache(key, data, at) VALUES (?,?,?)",
                      (anime._ck(t), "[]", old + i if t in terms[5:7] else time.time()))
    q, done, total = anime._fill_queue()
    assert q == [] and done == total                    # default: answers are kept for good
    assert anime.fill()["asked"] == 0
    monkeypatch.setenv("ANIME_REFRESH_DAYS", "90")
    assert anime._fill_queue()[0] == terms[5:7]
    assert anime.fill()["asked"] == 2


def test_found_lines_never_expire(nade):
    anime.remember("猫", [{"id": "x"}])
    assert anime.cached("猫", now=time.time() + 5 * 365 * 86400) == [{"id": "x"}]
    anime.remember("犬", [])
    assert anime.cached("犬", now=time.time() + 29 * 86400) == []
    assert anime.cached("犬", now=time.time() + 31 * 86400) is None


def test_fill_off_without_key_and_endpoint_needs_secret(client, monkeypatch):
    monkeypatch.delenv("NADESHIKO_API_KEY", raising=False)
    monkeypatch.delenv("ANIME_KEY", raising=False)
    assert client.get("/anime-fill/run").status_code == 403
    r = client.get("/anime-fill/run", headers={"Authorization": "Bearer s3cret"})
    assert r.status_code == 200 and r.json()["why"] == "off"


# ── the word's meaning and the plain translation ────────────────────────────────
def test_answer_carries_the_words_meaning(client, user, nade):
    _, h = user
    w = a_word()
    r = client.get(f"/anime/{w['id']}", headers=h).json()
    assert r["gloss"] == {"en": w["english"], "fa": w["persian"]}
    p = client.get(f"/anime/{a_word()['id']}?peek=1", headers=h).json()
    assert p["gloss"]["en"] == w["english"]


def test_plain_translation_switch_and_cached_per_scene(client, user, nade, monkeypatch):
    import ai
    _, h = user
    w = a_word()
    client.get(f"/anime/{w['id']}", headers=h)
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    asked = []
    monkeypatch.setattr(ai, "_post", lambda system, turns, mx=700: asked.append((system, turns)) or "There is a ⟦cat⟧.")
    monkeypatch.setenv("ANIME_PLAIN", "0")
    assert client.get(f"/anime/{w['id']}/plain/s1", headers=h).json()["why"] == "off"
    monkeypatch.delenv("ANIME_PLAIN")
    with userdb.conn() as c:
        c.execute("DELETE FROM ai_cache")
        c.execute("DELETE FROM counters WHERE key LIKE ?", ("ai:%",))
    assert client.get(f"/anime/{w['id']}", headers=h).json()["plain"] is True
    r = client.get(f"/anime/{w['id']}/plain/s1?lang=fa", headers=h).json()
    assert r == {"text": "There is a ⟦cat⟧.", "why": None}
    system, turns = asked[0]
    assert "Persian" in system and turns == [("user", "<line>猫がいる</line>")]
    assert w["persian"] in system                         # the word's own meaning guides it
    again = client.get(f"/anime/{w['id']}/plain/s1?lang=fa", headers=h).json()
    assert again["text"] == "There is a ⟦cat⟧." and len(asked) == 1     # once per scene for everybody
    assert client.get(f"/anime/{w['id']}/plain/zzz", headers=h).status_code == 404   # only lines we keep


def test_plain_translation_keeps_one_clean_mark(client, user, nade, monkeypatch):
    import ai
    _, h = user
    w = a_word()
    client.get(f"/anime/{w['id']}", headers=h)
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    with userdb.conn() as c:
        c.execute("DELETE FROM ai_cache")
        c.execute("DELETE FROM counters WHERE key LIKE ?", ("ai:%",))
    answers = iter(["There is a ⟦cat⟧.", "A ⟦cat⟧ and a ⟦cat⟧."])
    monkeypatch.setattr(ai, "_post", lambda system, turns, mx=700: next(answers))
    assert client.get(f"/anime/{w['id']}/plain/s1", headers=h).json()["text"] == "There is a ⟦cat⟧."
    w_en = w["english"].split(",")[0].strip()
    if w_en.lower() == "cat":                                 # broken mark: the meaning is found in the text
        assert client.get(f"/anime/{w['id']}/plain/s5", headers=h).json()["text"] == "A ⟦cat⟧ and a cat."


def test_highlight_is_found_when_gemini_forgets_it(client, user, nade, monkeypatch):
    import ai
    _, h = user
    w = a_word()
    client.get(f"/anime/{w['id']}", headers=h)
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    with userdb.conn() as c:
        c.execute("DELETE FROM ai_cache")
        c.execute("DELETE FROM counters WHERE key LIKE ?", ("ai:%",))
    calls = []

    def fake(system, turns, mx=700):
        calls.append(system)
        return "The kitty is here." if len(calls) == 1 else "kitty"
    monkeypatch.setattr(ai, "_post", fake)
    r = client.get(f"/anime/{w['id']}/plain/s1", headers=h).json()
    assert r["text"] == "The ⟦kitty⟧ is here." and len(calls) == 2      # one small extra call
    assert client.get(f"/anime/{w['id']}/plain/s1", headers=h).json()["text"] == "The ⟦kitty⟧ is here."
    assert len(calls) == 2                                              # saved for good


def test_old_saved_translation_gets_marked_once(client, user, nade, monkeypatch):
    import ai
    _, h = user
    w = a_word()
    client.get(f"/anime/{w['id']}", headers=h)
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    with userdb.conn() as c:
        c.execute("DELETE FROM ai_cache")
        c.execute("DELETE FROM counters WHERE key LIKE ?", ("ai:%",))
    ai.remember(ai._ck("plain", "en", "s1"), "Look, a kitty.")             # saved before marks existed
    calls = []
    monkeypatch.setattr(ai, "_post", lambda system, turns, mx=700: calls.append(1) or "nothing like it")
    r = client.get(f"/anime/{w['id']}/plain/s1", headers=h).json()
    assert r["text"] == "Look, a kitty." + ai.NO_MARK and len(calls) == 1
    client.get(f"/anime/{w['id']}/plain/s1", headers=h)
    assert len(calls) == 1                                              # never asked again


# ── the word is always marked in the Japanese line ──────────────────────────────
def test_line_without_mark_gets_the_word_marked():
    w = {"kanji": "行く", "reading": "いく"}
    ja = [["明日", 0, "あした"], ["、学校に", 0, ""], ["行", 0, "い"], ["きたくないよ。", 0, ""]]
    got = anime._ensure_mark(ja, w)
    assert [p for p in got if p[1]] == [["行", 1, "い"]]                  # the kanji stem, ruby kept
    assert "".join(p[0] for p in got) == "明日、学校に行きたくないよ。"
    plain = [["猫がいるよ", 0, ""]]
    assert anime._ensure_mark(plain, {"kanji": "猫", "reading": "ねこ"}) == [["猫", 1, ""], ["がいるよ", 0, ""]]
    marked = [["猫", 1, ""], ["だ", 0, ""]]
    assert anime._ensure_mark(marked, {"kanji": "犬"}) is marked         # Nadeshiko's mark wins


def test_tokens_mark_conjugated_forms_when_highlight_is_missing():
    toks = [{"s": "行きたい", "d": "行く", "r": "イキタイ", "b": 0, "e": 4, "p": "動詞", "f": [{"t": "行", "r": "い"}, {"t": "きたい"}]},
            {"s": "よ", "d": "よ", "r": "ヨ", "b": 4, "e": 5, "p": "助詞"}]
    got = anime._ruby("行きたいよ", "行きたいよ", toks, "行く")
    assert got[0] == ["行", 1, "い"] and ["きたい", 1, ""] in got and got[-1] == ["よ", 0, ""]


def test_served_lines_are_marked(client, user, nade, monkeypatch):
    _, h = user
    w = a_word()
    unmarked = json.loads(json.dumps(ANSWER))
    for sgm in unmarked["segments"]:
        sgm["textJa"]["highlight"] = ""
    monkeypatch.setattr(anime, "_post", lambda b: unmarked)
    items = client.get(f"/anime/{w['id']}", headers=h).json()["items"]
    assert items and all(any(p[1] for p in i["ja"]) for i in items if anime.term_of(w) in "".join(p[0] for p in i["ja"]))
