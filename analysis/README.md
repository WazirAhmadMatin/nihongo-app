# Retention analysis

Where do new learners drop off, how long do they stay, and what do the ones who stay do first?

## Files

| file | what it is |
|---|---|
| `retention_analysis.py` | the notebook (jupytext "percent" format: open it in VS Code or Jupyter, or run it as a script) |
| `synthetic.py` | a simulated dataset with planted effects, so the notebook runs without real data |
| `../backend/retention.py` | the analysis itself, shared with the owner's in-app dashboard, with tests in `backend/tests/test_retention.py` |

## Getting data, safely

1. In the bot, the owner sends `/export`. The bot replies with `nihongo_export_<date>.json`.
2. Save it as `analysis/data/nihongo_export_<date>.json`. `analysis/data/` and `analysis/out/` are in
   `.gitignore`: **real data never goes into GitHub.**
3. `pip install -r analysis/requirements.txt`
4. `python analysis/retention_analysis.py analysis/data/nihongo_export_<date>.json`

The file has no names, usernames or Telegram ids. Each user is a 10-character hash of their id with a
random salt that changes on every export, so two exports can't be joined and a hash can't be traced
back to a person. No database credentials are needed or used. Without a file argument (or with
`--demo`), the notebook uses `synthetic.py` and every chart is stamped "SIMULATED DATA".

## Definitions

- **Day 0** is the day of `/start`, in Tokyo time. An **active day** is a day the user opened the
  Mini App or answered anything (cards, quizzes, bot polls, kana, kanji).
- **Funnel:** started the bot → joined the channel (required to use the app) → opened the app →
  first lesson → came back (day 1+) → still here day 7+ → still here day 30+. Each day-N step counts
  only users who joined at least N days ago.
- **Churned:** no active day for 7 days. Anyone active more recently is censored in the survival
  analysis rather than counted as gone.
- **Redesign:** the new look and first-run flow went live on 2026-12-15 (PRs 109–111). Every
  comparison splits users at that date.

## Methods

- Weekly cohort retention matrix (share of each join-week active in week 0, 1, 2 …).
- Kaplan–Meier survival curve for learners, before vs. after the redesign, with a log-rank test.
- Day-7 return rate with vs. without each day-0/1 behaviour, with 95% Wilson intervals and a
  two-proportion z-test, then a logistic regression that adjusts the behaviours for each other.
- Hardest words: miss rate shrunk towards the average, `(misses + 5·avg) / (tries + 5)`, minimum 5 tries.

## Limits

- Small numbers: with a few hundred users, intervals are wide. Read the CIs, not just the point.
- Correlation, not cause: motivated learners do more of everything. Use an A/B test to prove that a
  behaviour *causes* people to stay.
- App opens were only logged from the date in `tracking_since`. Before that, "opened the app" is
  inferred from studying.
- Taps (used for "opened the alphabet course") are kept for 60 days only.
- Users who joined after the redesign can't have day-7 numbers until a week has passed.
