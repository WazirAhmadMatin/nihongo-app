"""PreToolUse hook: stop edits that could leak secrets, break installs or turn off login checks.

Blocks (exit code 2, the reason goes back to Claude):
- any .env file except .env.example (secrets live in Vercel, never in the repo)
- package-lock.json (change package.json and let npm write the lock file)
- DEV_MODE=1 written into deploy config (vercel.json, GitHub workflows, shell scripts)
"""
import json, os, re, sys

try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(0)
tool = data.get("tool_input") or {}
path = tool.get("file_path") or ""
name = os.path.basename(path)
norm = path.replace("\\", "/")


def block(msg):
    print(msg, file=sys.stderr)
    sys.exit(2)


if name.startswith(".env") and name != ".env.example":
    block(f"Blocked: {name} holds secrets. Secrets belong in Vercel environment variables, never in the repo.")
if name == "package-lock.json":
    block("Blocked: don't edit package-lock.json by hand. Change package.json and run npm install.")

text = tool.get("content") or tool.get("new_string") or ""
for e in tool.get("edits") or []:
    text += "\n" + (e.get("new_string") or "")
deploy = name == "vercel.json" or "/.github/workflows/" in norm or name.endswith(".sh") or name == "Dockerfile"
if deploy and re.search(r"""DEV_MODE["']?\s*[:=]\s*["']?1""", text):
    block("Blocked: DEV_MODE=1 turns off Telegram login checks and must never reach production config.")
sys.exit(0)
