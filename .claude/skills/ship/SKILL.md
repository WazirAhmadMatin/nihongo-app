---
name: ship
description: Ship the current work - run tests on SQLite and Postgres, build the frontend, open a PR, wait for CI and squash-merge.
disable-model-invocation: true
---

Ship the current changes with this repo's standing workflow. Stop and report at the first failure.

1. **Branch.** If on `main`, create a branch (`git checkout -b <short-topic>`). Never commit to `main`,
   never force-push it.
2. **Check for secrets.** Look at `git diff main...` and staged files: no tokens, `DATABASE_URL`
   values, `.env` files, or `DEV_MODE=1` in deploy config. Stop if any appear.
3. **Tests on SQLite:** `cd backend && python -m pytest -q tests`.
4. **Tests on Postgres:** if a throwaway Postgres is available (for example
   `docker run -d --rm -e POSTGRES_PASSWORD=test -p 5432:5432 postgres:16`), run the same command with
   `DATABASE_URL=postgresql://postgres:test@localhost:5432/postgres`. Never point it at Neon.
   If no local Postgres is available, say so and rely on the CI `backend (postgres)` job.
5. **Frontend build** if anything under `frontend/` changed: `cd frontend && npm ci && npm run build`.
6. **Content checks** if `backend/data/phrases.json` or `it_japanese.json` changed:
   `python tools/check_phrases.py` / `python tools/check_it.py`. If Persian text changed, run the
   `persian-reviewer` subagent on the diff.
7. **Commit and push** with a plain-language message saying what changed for users.
8. **Open a PR** against `main` with a short summary of what users will notice.
9. **Wait for CI** (`tests` workflow: backend sqlite, backend postgres, frontend). Fix failures and push again.
10. **Squash-merge** once all checks are green (standing permission; no need to ask), then report the PR link.

Batch related work into one PR: the free Vercel plan allows ~100 deploys a day, and every merge to `main` deploys.
