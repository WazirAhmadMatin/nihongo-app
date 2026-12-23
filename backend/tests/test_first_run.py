"""First run: a new user's language follows their Telegram, and is never changed afterwards."""
import userdb


def test_a_persian_telegram_starts_in_persian():
    assert userdb.ensure_user(7001, "Sara", language_code="fa")["lang"] == "fa"
    assert userdb.ensure_user(7002, "Sam", language_code="en-US")["lang"] == "en"
    assert userdb.ensure_user(7003, "Ali")["lang"] == "en"


def test_the_language_is_only_set_once():
    userdb.ensure_user(7004, "Sara", language_code="fa")
    userdb.update_settings(7004, lang="en")                            # they chose English
    assert userdb.ensure_user(7004, "Sara", language_code="fa")["lang"] == "en"
