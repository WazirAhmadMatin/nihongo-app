""""See it in anime" (Nadeshiko): key off → link only, SAFE-only filter, cache, caps, no HTML passed on.
Nadeshiko is never called: anime._post is replaced by a fake."""
import json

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
    assert items[0]["ja"] == [["猫", 1], ["がいる", 0]]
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


def test_empty_result_kept_one_day(nade):
    anime.remember("ぬぬぬ", [])
    assert anime.cached("ぬぬぬ") == []
    import time
    assert anime.cached("ぬぬぬ", now=time.time() + 2 * 86400) is None


def test_anime_key_name(monkeypatch):
    monkeypatch.delenv("NADESHIKO_API_KEY", raising=False)
    monkeypatch.setenv("ANIME_KEY", " k2 ")
    assert anime.enabled() and anime._key() == "k2"
