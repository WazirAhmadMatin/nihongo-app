"""Draft study content with Gemini's FREE tier, offline (GitHub Actions), for a person to review.

Nothing written here reaches the app by itself: every file goes to data/drafts/, every row has
status "draft", and the app never reads that folder. A native speaker (and the persian-reviewer
agent for Persian) checks the rows; only then are they copied into the real content files.

Tasks:
  memory    an original memory story for each word, in English and Iranian Persian
            → data/drafts/memory/<level>.tsv   id, word, reading, story_en, story_fa, status
  check-fa  a second opinion on our Persian meaning and example (Iranian Persian, not Dari;
            right meaning) → data/drafts/check_fa/<level>.tsv   id, word, verdict, note, suggestion, status

Free-tier safety: words go 10 to a request, one request every --gap seconds (default 7, about
8 a minute), and at most --max-requests per run (default 60). Words that already have a draft are
skipped, so the next run carries on. Use a key from a DIFFERENT Google Cloud project than the
app's, so the app's daily quota is never touched (GitHub secret GEMINI_API_KEY_DRAFTS).

    GEMINI_API_KEY=... python tools/draft_content.py --task memory --level N5 --count 40
    python tools/draft_content.py --task memory --level N5 --count 3 --dry-run   # prints the prompt
"""
import argparse
import csv
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "backend"))
import vocab  # noqa: E402

API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
BATCH = 10

COMMON = """You write study material for a Japanese vocabulary app. Everything you write must be your
own original wording (never copy from textbooks or websites). Persian must be Iranian Persian
(فارسی ایران): Iranian words and spelling, never Dari or Afghan words (بیمارستان not شفاخانه,
ژاپن not جاپان). Examples mention Iran, never Afghanistan. Never use time-of-day greetings.
Answer with JSON only: a list with one object per word, in the same order, with the given "id"."""

TASKS = {
    "memory": {
        "fields": ["story_en", "story_fa"],
        "prompt": """For each word write a short, vivid memory story (mnemonic) that links the SOUND of the
reading to the MEANING, so a learner remembers it. At most 25 words each. Keep it kind and
family-friendly. Give it in English ("story_en") and in Iranian Persian ("story_fa"; the Persian story
may use a different sound link that works for Persian speakers).
Object keys: id, story_en, story_fa.""",
    },
    "check-fa": {
        "fields": ["verdict", "note", "suggestion"],
        "prompt": """For each word check our Persian meaning ("fa") and Persian example ("example_fa")
against the Japanese and English. verdict: "ok", or "fix" if the meaning is wrong, unnatural, or uses
Dari/Afghan words. note: one short English line saying what is wrong (empty if ok). suggestion: the
better Iranian Persian meaning (empty if ok).
Object keys: id, verdict, note, suggestion.""",
    },
}


def words_for(level: str):
    return [w for w in vocab.WORDS if w["level"] == level]


def item(w: dict, task: str) -> dict:
    base = {"id": w["id"], "word": w["kanji"], "reading": w["reading"] or w["kanji"], "english": w["english"]}
    if task == "check-fa":
        base.update(jp_example=w.get("example_jp", ""), en_example=w.get("example_en", ""),
                    fa=w.get("persian", ""), example_fa=w.get("example_fa", ""))
    return base


def out_path(task: str, level: str) -> str:
    return os.path.join(ROOT, "data", "drafts", task.replace("-", "_"), f"{level}.tsv")


def done_ids(path: str) -> set:
    if not os.path.exists(path):
        return set()
    with open(path, encoding="utf-8") as f:
        return {row["id"] for row in csv.DictReader(f, delimiter="\t")}


def call(prompt: str, key: str, model: str) -> list:
    body = {"contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.7, "maxOutputTokens": 4000,
                                 "responseMimeType": "application/json"}}
    req = urllib.request.Request(API.format(model=model), data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", "x-goog-api-key": key})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = json.loads(r.read())
    text = "".join(p.get("text", "") for p in data["candidates"][0]["content"]["parts"] if not p.get("thought"))
    text = re.sub(r"^```(json)?|```$", "", text.strip()).strip()
    out = json.loads(text)
    return out if isinstance(out, list) else []


def one_line(s) -> str:
    return re.sub(r"\s+", " ", str(s or "")).strip()


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--task", choices=sorted(TASKS), required=True)
    ap.add_argument("--level", choices=vocab.LEVELS, required=True)
    ap.add_argument("--count", type=int, default=40, help="words this run")
    ap.add_argument("--max-requests", type=int, default=60)
    ap.add_argument("--gap", type=float, default=7.0, help="seconds between requests")
    ap.add_argument("--model", default=os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)

    task = TASKS[a.task]
    path = out_path(a.task, a.level)
    have = done_ids(path)
    todo = [w for w in words_for(a.level) if w["id"] not in have][:max(0, a.count)]
    if not todo:
        print("nothing left to draft")
        return 0
    batches = [todo[i:i + BATCH] for i in range(0, len(todo), BATCH)][:a.max_requests]
    if a.dry_run:
        print(COMMON + "\n\n" + task["prompt"] + "\n\nWords:\n" +
              json.dumps([item(w, a.task) for w in batches[0]], ensure_ascii=False, indent=1))
        return 0
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if not key:
        print("GEMINI_API_KEY is not set (add the GitHub secret GEMINI_API_KEY_DRAFTS)", file=sys.stderr)
        return 2

    os.makedirs(os.path.dirname(path), exist_ok=True)
    new_file = not os.path.exists(path)
    cols = ["id", "word", "reading", *task["fields"], "status"]
    wrote = 0
    with open(path, "a", encoding="utf-8", newline="") as f:
        out = csv.DictWriter(f, fieldnames=cols, delimiter="\t", extrasaction="ignore")
        if new_file:
            out.writeheader()
        for n, batch in enumerate(batches):
            if n:
                time.sleep(a.gap)
            prompt = (COMMON + "\n\n" + task["prompt"] + "\n\nWords:\n" +
                      json.dumps([item(w, a.task) for w in batch], ensure_ascii=False))
            try:
                rows = call(prompt, key, a.model)
            except urllib.error.HTTPError as e:
                print(f"batch {n + 1}: HTTP {e.code}", file=sys.stderr)
                if e.code == 429:               # free quota used up: stop, the next run carries on
                    break
                continue
            except (urllib.error.URLError, TimeoutError, ValueError, KeyError, IndexError) as e:
                print(f"batch {n + 1}: {type(e).__name__}", file=sys.stderr)
                continue
            by_id = {str(r.get("id")): r for r in rows if isinstance(r, dict)}
            for w in batch:
                r = by_id.get(w["id"])
                if not r or not all(one_line(r.get(k)) or k in ("note", "suggestion") for k in task["fields"]):
                    continue
                out.writerow({"id": w["id"], "word": w["kanji"], "reading": w["reading"],
                              **{k: one_line(r.get(k)) for k in task["fields"]}, "status": "draft"})
                wrote += 1
            f.flush()
            print(f"batch {n + 1}/{len(batches)}: ok")
    print(f"wrote {wrote} draft rows to {os.path.relpath(path, ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
