"""PostToolUse hook: after a backend edit, run only that module's test file.

backend/kana.py -> backend/tests/test_kana.py; an edited test file runs itself.
The full suite (~2 minutes) is left to CI and /ship. A failure is reported back to Claude (exit 2).
"""
import json, os, subprocess, sys

try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(0)
path = ((data.get("tool_input") or {}).get("file_path") or "").replace("\\", "/")
root = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
backend = os.path.join(root, "backend")
if "/backend/" not in path or not path.endswith(".py"):
    sys.exit(0)
name = os.path.basename(path)
test = name if name.startswith("test_") else f"test_{name}"
test_path = os.path.join(backend, "tests", test)
if name == "conftest.py" or not os.path.exists(test_path):
    sys.exit(0)

env = dict(os.environ)
env.pop("DATABASE_URL", None)  # always the throwaway SQLite database, never a real one
try:
    r = subprocess.run([sys.executable, "-m", "pytest", "-q", "-x", f"tests/{test}"], cwd=backend,
                       capture_output=True, text=True, timeout=110, env=env)
except Exception:
    sys.exit(0)
if r.returncode == 5 or "No module named pytest" in r.stderr:
    sys.exit(0)
if r.returncode != 0:
    out = (r.stdout + r.stderr).strip().splitlines()
    print(f"tests/{test} failed after this edit:\n" + "\n".join(out[-40:]), file=sys.stderr)
    sys.exit(2)
sys.exit(0)
