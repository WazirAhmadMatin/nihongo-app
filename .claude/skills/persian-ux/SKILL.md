---
name: persian-ux
description: Rules for everything Persian users see. Use whenever you add or change a screen, feature, string, bot message, or Persian content (words, examples, kana, kanji, grammar, IT), even when the request doesn't mention Persian.
---

The owner wants these rules applied to everything added for Persian. A feature isn't finished until its
Persian version is, in the same PR as the English one.

## Words
- Iranian Persian (فارسی ایران), never Dari. Natural phrasing, not a word-for-word copy of the English.
- Polite شما everywhere: app, bot, courses, AI tutor. Only share captions, written to the user's friend, use تو.
- Ezafe after ه is «هٔ» (واژهٔ روز), never «ه‌ی». Half-spaces in می‌ and ها‌. Persian ی and ک.
- One term per thing: آزمونک quiz, خوانش reading quiz, مدال medal (badges are called medals too), آزمون میانی checkpoint,
  تسلط کامل mastered kanji, نام نمایشی display name, واژهٔ روز word of the day, گربهٔ معلم cat tutor.
- No English or Japanese left where Persian is expected: new server errors go in `SERVER_FA` (`i18n.jsx`),
  new word topics in `backend/topics_fa.py`.
- The Persian meaning comes first and biggest; English is the small second line.

## Numbers and dates (helpers from `useT()` / `i18n.jsx`)
- Persian digits: `num(n)`. Percent: `pct(n)`.
- Counts: `ratio(a, b)` gives «۲ از ۴». Never `a/b`: the slash is the Persian decimal point, so ۲/۴ reads as 2.4.
- Dates: `localDay(iso, lang)` (Persian calendar). Weeks start on Saturday.

## Right to left
- Back arrows point right, forward arrows left. The characters ‹ › mirror themselves; → ← and SVG icons don't,
  so give icons a `[dir=rtl]` rule.
- Progress bars, steps and calendars fill from the right: no `dir="ltr"` on them, and use logical CSS
  (`margin-inline-start`, `inset-inline-end`).
- Japanese goes in `<span className="jp" lang="ja">`; use `<bdi>` for Latin or Japanese inside a Persian line.
- Text inputs: `dir={inputDir(value)}`, so an empty box keeps its placeholder on the right.
- The review cards' swipe directions stay the same in both languages (flipping them would swap the grades).

## Type
- No letter spacing, capitals styling or tabular digits on Persian (`index.css` turns them off globally).
- Small labels need about 1px more than in English.

## Laws of UX, as a last look at each screen
- One clear main action; few choices at once; related things close together; big, reachable buttons.
- Works like the apps people already know; progress is visible; each session ends on a good moment.
- Reference: https://amir-abaris.vercel.app/notes/laws-of-ux

## Before the PR
1. Run the `persian-reviewer` subagent on the changed text and fix what it finds.
2. Look at each changed screen in Persian at phone width, light and dark, and once in English.
3. After editing `data/kana/kana.txt` or `data/persian*/`, run its build script (see CLAUDE.md).
