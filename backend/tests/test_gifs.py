"""GIPHY cat stock: fills, refreshes, survives failures. GIPHY itself is faked."""
import time
import pytest
import gifs


def fake_giphy(monkeypatch, per_query=50, fail=False):
    calls = []

    def search(q, offset=0):
        calls.append((q, offset))
        if fail:
            raise OSError("down")
        return [{"id": f"{q}-{offset}-{i}", "title": f"{q} GIF", "url": "https://giphy.com/x",
                 "images": {"fixed_width": {"webp": f"https://media/{q}/{offset}/{i}.webp",
                                            "url": f"https://media/{q}/{offset}/{i}.gif", "width": "200", "height": "180"}}}
                for i in range(per_query)]
    monkeypatch.setattr(gifs, "_search", search)
    monkeypatch.setenv("GIPHY_API_KEY", "test-key")
    return calls


@pytest.fixture(autouse=True)
def empty_stock():
    with gifs.userdb.conn() as c:
        c.execute("DELETE FROM gif_stock")
    yield


def test_no_key_means_no_gifs(monkeypatch):
    monkeypatch.delenv("GIPHY_API_KEY", raising=False)
    assert gifs.pick("win") == []


def test_full_refresh_collects_at_least_300_per_category(monkeypatch):
    fake_giphy(monkeypatch)
    for kind in ("win", "lose"):
        items = gifs.refresh(kind)
        assert len(items) >= 300 and len({g["id"] for g in items}) == len(items)
        assert all(g["webp"].endswith(".webp") and g["gif"].endswith(".gif") for g in items)
        assert all(" GIF" not in g["title"] for g in items)


def test_first_use_fills_the_stock_then_serves_from_the_database(monkeypatch):
    calls = fake_giphy(monkeypatch)
    first = gifs.pick("win", 3)
    n = len(calls)
    assert len(first) == 3 and len(gifs._load("win")[0]) >= 300
    gifs.pick("win", 3)
    assert len(calls) == n          # second request: no GIPHY call


def test_stale_stock_is_still_served_while_it_refreshes(monkeypatch):
    fake_giphy(monkeypatch)
    gifs.refresh("lose")
    with gifs.userdb.conn() as c:
        c.execute("UPDATE gif_stock SET fetched=?", (time.time() - 3 * 86400,))
    started = []
    monkeypatch.setattr(gifs, "_refresh_in_background", started.append)
    assert len(gifs.pick("lose", 3)) == 3 and started == ["lose"]


def test_a_failed_refresh_keeps_the_old_stock(monkeypatch):
    fake_giphy(monkeypatch)
    gifs.refresh("win")
    fake_giphy(monkeypatch, fail=True)
    assert gifs.refresh("win") == []
    assert len(gifs._load("win")[0]) >= 300


def test_avoid_skips_the_last_cat(monkeypatch):
    fake_giphy(monkeypatch, per_query=2)
    monkeypatch.setattr(gifs, "QUERIES", {"win": ["a"], "lose": ["b"]})
    items = gifs.refresh("win")
    ids = {g["id"] for g in items}
    last = items[0]["id"]
    for _ in range(20):
        assert gifs.pick("win", 1, {last})[0]["id"] != last
    assert {g["id"] for g in gifs.pick("win", 5, ids)} <= ids   # everything avoided: still answers


def test_cats_endpoint_never_fails(monkeypatch):
    from fastapi.testclient import TestClient
    import main
    monkeypatch.setattr(gifs, "pick", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("db down")))
    r = TestClient(main.app).get("/cats?avoid=x,y")
    assert r.status_code == 200 and r.json()["win"] == []


def test_background_refresh_is_not_retried_too_often(monkeypatch):
    started = []
    monkeypatch.setattr(gifs.threading, "Thread", lambda target, daemon: type("T", (), {"start": lambda self: started.append(1)})())
    gifs._last_try.clear(); gifs._refreshing.clear()
    gifs._refresh_in_background("win")
    gifs._refreshing.clear()
    gifs._refresh_in_background("win")
    assert len(started) == 1


def test_refresh_endpoint_needs_the_cron_key(monkeypatch):
    from fastapi.testclient import TestClient
    import main
    fake_giphy(monkeypatch)
    c = TestClient(main.app)
    assert c.get("/cats/refresh").status_code == 403
    monkeypatch.setattr(main, "CRON_SECRET", "s3cret")
    r = c.get("/cats/refresh", headers={"Authorization": "Bearer s3cret"})
    assert r.status_code == 200 and r.json()["win"] >= 300 and r.json()["lose"] >= 300
