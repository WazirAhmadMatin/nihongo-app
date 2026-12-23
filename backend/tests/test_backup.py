"""The daily backup (backup.py) and putting it back (tools/restore_backup.py)."""
import gzip, json, os, subprocess, sys, uuid

import pytest

import backup, share, userdb

TOOL = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "tools", "restore_backup.py")


@pytest.fixture
def owner(monkeypatch):
    """The owner's chat: the files that arrive in it"""
    got = []
    monkeypatch.setenv("ADMIN_CHAT_ID", "42")
    monkeypatch.setattr(share, "send_file", lambda chat, data, text, name, mime: got.append((chat, data, text, name)) or True)
    monkeypatch.setattr(backup.alerts, "_send", lambda text: got.append(text))
    monkeypatch.setattr(backup.alerts, "_last", {})
    forget()
    yield got
    forget()


def forget():
    with userdb.conn() as c:
        c.execute("DELETE FROM counters WHERE user_id=-1 AND key LIKE ?", ("backup:%",))


@pytest.fixture
def empty_db(tmp_path):
    """The address of a new, empty database, and a way to read it"""
    if not userdb.IS_PG:
        import sqlite3
        path = tmp_path / "restored.sqlite"
        yield f"sqlite:{path}", lambda sql: [tuple(r) for r in sqlite3.connect(path).execute(sql)]
        return
    import psycopg
    from psycopg.conninfo import conninfo_to_dict
    from urllib.parse import quote
    name = f"restore_{uuid.uuid4().hex[:10]}"
    with psycopg.connect(userdb.DATABASE_URL, autocommit=True) as c:
        c.execute(f"CREATE DATABASE {name}")
    p = conninfo_to_dict(userdb.DATABASE_URL)
    url = (f"postgresql://{quote(p.get('user', 'postgres'))}:{quote(p.get('password') or '')}"
           f"@{p.get('host', 'localhost')}:{p.get('port', 5432)}/{name}")

    def read(sql):
        with psycopg.connect(url) as c:
            return c.execute(sql).fetchall()
    yield url, read
    with psycopg.connect(userdb.DATABASE_URL, autocommit=True) as c:
        c.execute(f"DROP DATABASE {name} WITH (FORCE)")


def restore(file, url):
    env = {**os.environ, "RESTORE_URL": url}
    return subprocess.run([sys.executable, TOOL, str(file)], env=env, capture_output=True, text=True)


def test_every_table_is_saved_or_left_out_on_purpose():
    with userdb.conn() as c:
        have = {r[0] for r in c.execute("SELECT table_name FROM information_schema.tables WHERE table_schema='public'" if userdb.IS_PG
                                        else "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").fetchall()}
    assert have == set(backup.TABLES) | backup.REFILLED


def test_a_backup_comes_back_the_same(client, user, tmp_path, empty_db):
    uid, h = user
    for w in userdb.vocab.WORDS[:5]:
        userdb.grade(uid, w["id"], 2)
    with userdb.conn() as c:
        c.execute("INSERT INTO my_words(user_id, word, reading, meaning, created_at) VALUES (?,?,?,?,?)",
                  (uid, "猫?", "ねこ", "گربه \"%s\"\n", 1.25))
    data, counts = backup.dump()
    file = tmp_path / "b.jsonl.gz"
    file.write_bytes(data)
    url, read = empty_db
    done = restore(file, url)
    assert done.returncode == 0, done.stdout + done.stderr
    assert counts["cards"] >= 5
    for table in backup.TABLES:
        cols = {"counters": "user_id, key, value"}.get(table, "*")
        rows = f"SELECT {cols} FROM {table}" + (" WHERE substr(key, 1, 7) <> 'schema:'" if table == "counters" else "")
        with userdb.conn() as c:
            before = [tuple(r) for r in c.execute(rows).fetchall()]
        assert sorted(map(repr, read(rows))) == sorted(map(repr, before)), table
    if userdb.IS_PG:                       # the next new row must not take a number that is in use
        assert read("SELECT nextval(pg_get_serial_sequence('my_words', 'id'))")[0][0] > read("SELECT max(id) FROM my_words")[0][0]
    again = restore(file, url)             # now it has users
    assert again.returncode != 0 and "already has users" in again.stderr


def test_a_damaged_or_foreign_file_is_refused(tmp_path, empty_db):
    url, _ = empty_db
    data, _ = backup.dump()
    lines = gzip.decompress(data).splitlines(keepends=True)
    for bad in (data[:len(data) // 2], gzip.compress(b"".join(lines[:-3])), gzip.compress(b'{"users": []}\n')):
        file = tmp_path / "bad.gz"
        file.write_bytes(bad)
        assert restore(file, url).returncode != 0


def test_once_a_day_to_the_owner(client, owner, monkeypatch):
    assert client.get("/backup/run").status_code == 403
    assert client.get("/backup/run?key=s3cret").json() == {"backup": "sent"}
    (chat, data, text, name), = owner
    assert chat == "42" and name.endswith(".jsonl.gz")
    assert json.loads(gzip.decompress(data).splitlines()[0])["format"] == backup.FORMAT
    assert client.get("/backup/run?key=s3cret").json() == {"backup": "not due"}
    assert client.get("/reminders/run?key=s3cret").json()["backup"] == "not due"
    assert len(owner) == 1 and backup.last()


def test_the_reminder_run_steps_in(client, owner):
    assert client.get("/reminders/run?key=s3cret").json()["backup"] == "sent"


def test_a_failure_is_reported_and_not_repeated_at_once(client, owner, monkeypatch):
    monkeypatch.setattr(share, "send_file", lambda *a: False)
    assert client.get("/backup/run?key=s3cret").json() == {"backup": "failed"}
    assert "daily backup" in owner[0] and backup.last() is None
    assert client.get("/backup/run?key=s3cret").json() == {"backup": "not due"}
    with userdb.conn() as c:
        c.execute("UPDATE counters SET value=value-? WHERE user_id=-1 AND key='backup:try'", (backup.RETRY * 3600 + 5,))
    assert client.get("/backup/run?key=s3cret").json() == {"backup": "failed"}


@pytest.mark.parametrize("chat", ["", "-100123", "@channel"])
def test_never_to_a_group_or_nobody(client, owner, monkeypatch, chat):
    monkeypatch.setenv("ADMIN_CHAT_ID", chat)
    assert client.get("/backup/run?key=s3cret").json() == {"backup": "off"}
    assert not owner
