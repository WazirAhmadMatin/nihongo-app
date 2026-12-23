"""tools/draft_content.py: drafts only, resumes, never needs the app's key."""
import csv, importlib.util, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
spec = importlib.util.spec_from_file_location("draft_content", os.path.join(ROOT, "tools", "draft_content.py"))
dc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dc)


def test_drafts_are_marked_and_resume(tmp_path, monkeypatch):
    monkeypatch.setattr(dc, "out_path", lambda task, level: str(tmp_path / f"{level}.tsv"))
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    calls = []

    def fake(prompt, key, model):
        calls.append(prompt)
        import json, re
        words = json.loads(prompt.split("Words:\n", 1)[1])
        return [{"id": w["id"], "story_en": f"story {w['id']}", "story_fa": "داستان"} for w in words]
    monkeypatch.setattr(dc, "call", fake)
    assert dc.main(["--task", "memory", "--level", "N5", "--count", "12", "--gap", "0"]) == 0
    assert dc.main(["--task", "memory", "--level", "N5", "--count", "5", "--gap", "0"]) == 0
    rows = list(csv.DictReader(open(tmp_path / "N5.tsv", encoding="utf-8"), delimiter="\t"))
    assert len(rows) == 17 and len({r["id"] for r in rows}) == 17
    assert all(r["status"] == "draft" for r in rows)
    assert len(calls) == 3                                   # 10 + 2, then 5
    assert "Iranian Persian" in calls[0] and "original" in calls[0]


def test_no_key_no_call(tmp_path, monkeypatch):
    monkeypatch.setattr(dc, "out_path", lambda task, level: str(tmp_path / f"{level}.tsv"))
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    assert dc.main(["--task", "check-fa", "--level", "N4", "--count", "3"]) == 2
