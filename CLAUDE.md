# Nihongo app: rules for Claude

A Telegram bot (@NihongoVocabBot) and Mini App for learning Japanese (JLPT N5–N1 vocabulary,
kana course, kanji section, IT Japanese). Users must join the channel @NihongoLandRN5.

## Stack
- `backend/`: FastAPI + python-telegram-bot, deployed on Vercel (webhook). Entry `main.py`, bot `bot.py`.
- `frontend/`: React + Vite Mini App, deployed on Vercel.
- User progress: Neon Postgres in production (`DATABASE_URL`), SQLite locally and in tests.
- Reviews: one deck for words, IT words, kanji and grammar. Kana cards are reviewed apart, only during the alphabet
  course; a page's own button reviews only its kind (`/deck?kinds=kanji`, its part of today's share), so a button opens what it names;
  once `kana.status` says `reads`, the course also leaves Learn (it stays in Settings). A day has a size
  (`deck.day_size`): the most urgent cards first, the rest wait and new words slow down. Ids say the kind
  (`backend/items.py`), all share `userdb.schedule` and the `cards` table; a new kind is one entry in
  `backend/deck.py` and one card face in `frontend/src/review/faces.jsx`.
  The schedule is FSRS-6 with its standard weights at 90% (`backend/memory.py`, `stability`/`difficulty` in `cards`); cards from before
  it are converted at their next grade from `ivl` and `ease`. The days on the buttons come from the server (`next`), never from the app.
- The day: `backend/daily.py` works out today's path for Home and the bot's `/today`, and what the cat tutor knows
  about the learner. A wrong quiz or poll answer goes through `userdb.comes_back` (in the deck by tomorrow).
  Grammar questions in the quizzes: `backend/grammar_quiz.py`.
- The app has five tabs (`frontend/src/App.jsx`): Today, Learn (courses, `GET /learn`), Quiz, Words, Me; other screens
  belong to a tab (`TAB_OF`). Learners see only streak, hearts and medals (badges are called medals), plus the weekly
  ranking in Me. Paw points and cat ranks are still counted on the server but shown nowhere.
- Repeated mistakes (`backend/mistakes.py`): words and kanji missed twice or more, sent by the bot as two PDFs; the buttons are
  in Words, "To fix". Its fonts and the picture cards' come from `tools/build_card_fonts.py`.
- Speed: a screen's request reads the database in few trips: list its SELECTs in the `reads()` it passes to
  `userdb.fetch_ahead` (the same text and arguments are then answered from memory; `tests/test_speed.py` holds the limits).
  Tables are created only in `userdb.py`: a cold start skips the set-up while that file is unchanged.
  A cold start connects to Neon in a thread (`userdb._Start`) while the code loads; `GET /health` shows its steps (`boot.py`).
  Above 225 MB Vercel adds the Python packages at every cold start (`packages_added` in `/health`): big files the server
  doesn't read go in `excludeFiles` in `backend/vercel.json` (`.vercelignore` alone let the voice clips through).
  The app asks its own address (`/api/…`, rewritten to the backend in `frontend/vercel.json`), and
  `frontend/src/saved.js` keeps each screen's last answer on the phone, shown at once and then refreshed.
  Klee One is served by the app in small files, kana first, then kanji in the order learners meet them
  (`frontend/src/fonts`, `tools/build_app_fonts.py`, run it again if content brings rarer kanji). What a tap will need is
  asked for early: `api.soon(path)` (dropped once something is learned), `fontsFor`, `grammar/ahead.js`.
- telegram.org can be blocked where Telegram itself works: `frontend/src/telegramFallback.js` then signs in and runs the back button without Telegram's script.
- Channel posts open the app on their word or kanji (`?startapp=w_<id>` / `k_<hex>`) once the bot has a main Mini App.
- Vocabulary: `backend/data/jlpt_vocab.sqlite` (read-only, shipped with the backend).
- Voices (owner's choice, Dec 23): ZONOS3-Mini, man (a clone of fumifumi) and woman in turn (a second woman in dialogues), "Voices (ZONOS3)" workflow
  (`voices-zonos.yml`, `tools/build_voices_zonos.py`, `what`: grammar, it, words, phrases). It can't be told a kanji's reading and may add words, so `tools/voice_ear.py`
  listens to every take and compares it with our furigana. To record all again, raise `TAKE` in `backend/grammar.py` (letters and cases: `TAKE_TOLD`) (IT: `?v=` in `ITTab.jsx`); `ids` for some.
  A word on its own comes out with a wrong melody and more talk after it: the word clips cut it from a longer line and keep the take nearest to the dictionary's accent (`tools/voice_tune.py`).
  The furigana of the word list's examples comes from `tools/word_lines.py`, what the dictionary gets wrong from `data/voices/readings.tsv`;
  the IT furigana from `tools/it_furigana.py` (a reading that depends on its neighbours goes in `AROUND` there).
  Only the kana course still has its Style-Bert-VITS2 clips ("Voices (natural)" workflow, `voices-sbv2.yml`, 小春音アミ よふかし, tune=calm, which goes through a vocoder that sounds robotic).
- Backup: `backend/backup.py` sends every table (from `userdb.SCHEMA`, caches left out) as a file to the owner's chat once a
  day; `tools/restore_backup.py` puts one into a new, empty database. Never commit such a file.

## Commands
- Backend tests (SQLite): `cd backend && python -m pytest -q tests` (about 2 minutes)
- Backend tests (Postgres): same, with `DATABASE_URL=postgresql://...` set to a throwaway database
- One test file: `cd backend && python -m pytest -q tests/test_kana.py`
- Frontend build: `cd frontend && npm ci && npm run build`
- Content checks: `python tools/check_phrases.py`, `python tools/check_it.py`
- Content sources and their build scripts: `data/kana/kana.txt` → `tools/build_kana.py`;
  `data/grammar/` (books, one file per level, readings) → `tools/build_grammar.py` (needs fugashi, unidic-lite);
  `data/grammar/practice.txt` (per point: the rule, one sentence laid over both languages, one question on meaning; a lesson with all its points here gets the three short screens) → `tools/build_practice.py`;
  `data/grammar/examples/` (at least 8 per point, easy to hard, real sentences with their source) → `tools/build_examples.py`, after build_grammar;
  `data/grammar/letters/<level>.txt` (the level's lessons as one letter, every point in it) → `tools/build_letters.py`;
  `data/grammar/cases/<level>.txt` (N3 up: a level as a mystery; N3 is open to all, N2 and N1 open by finishing the grammar before them (`grammar.AFTER`); each lesson compares its points in pairs and gives a clue; N1 is `look: novel`, pages of a book in vertical text, `Novel.jsx`) → `tools/build_cases.py`;
  `data/kanji/content.tsv` → `tools/build_kanji_learn.py`; `data/persian*/` → `tools/load_persian.py`.

## Workflow (standing rules from the owner)
- Never commit to `main` and never force-push it. Branch from `main` → PR → wait for CI → squash-merge.
  The owner has given standing permission to squash-merge once CI is green; no need to ask.
- Run the tests on both SQLite and Postgres before merging (CI runs both; both must pass).
- Batch changes into few merges: Vercel's free plan allows ~100 deploys a day, a merge uses two (frontend, backend),
  and only `main` is built. Work on `claude/` branches: `git.deploymentEnabled` keeps them out of the count, while a push
  to another branch uses two as well, even though `ignoreCommand` cancels it.
- Stay strictly on free plans. Never upgrade or add a paid service.
- Never put secrets in GitHub (tokens, `DATABASE_URL`, `CRON_SECRET`, API keys). They live in Vercel env vars.
- Never set `DEV_MODE=1` in production (it turns off Telegram login checks).

## Content rules
- Persian must be Iranian Persian (فارسی ایران), never Dari. No Dari alternatives next to a word
  (بیمارستان, not "بیمارستان، شفاخانه"; ژاپن, not جاپان). Examples mention Iran, not Afghanistan.
  Use the `persian-reviewer` subagent on new or changed Persian text.
- Everything new must also work well in Persian: follow the `persian-ux` skill (`.claude/skills/persian-ux`)
  whenever you add or change anything users see.
- Copyrighted books are used only as a topic map. All wording (Japanese, English, Persian) must be
  our own; `tools/check_phrases.py` / `check_it.py --book` catch copied 12+ character runs.
- Kanji rows get `reviewed=1` only after a native speaker checks them.

## Channel and owner features
- Channel: 5 posts a day at 08/11/14/17/20 JST. Vercel's free crons run at any minute of their hour, so the cron in the hour
  before books the post in a Vercel Queue for the exact time (`backend/post_worker.py`); the one after it is the safety net.
  Vercel installs from `backend/pyproject.toml`, the tests from `requirements.txt`: change both. Never use time-of-day wording ("good morning"):
  readers are worldwide.
  Its picture cards change look by date in Japan (`postcard.season()`): Christmas 1–26 Dec, New Year 27 Dec–7 Jan, else normal.
- IT Japanese section is owner-only (`ADMIN_CHAT_ID` / `IT_USERS`).
- Owner bot commands: `/admin` (usage, retention, taps), `/user <@username or id>` (one person's history), `/givehearts <@username or id> [n]`, `/givehearts all [n]` (everyone, once a day).

## Claude Code setup in this repo
- `.claude/hooks/guard.py` blocks edits to `.env*` files, lock files and `DEV_MODE=1` in deploy config.
- `.claude/hooks/run_related_test.py` runs the matching backend test file after each backend edit.
- `persian-ux` (`.claude/skills/persian-ux`) holds the Persian wording, number and right-to-left rules.
- `/ship` (`.claude/skills/ship`) runs the release routine above.
