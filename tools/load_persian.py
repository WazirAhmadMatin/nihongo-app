"""Load the Persian meanings in data/persian/N?.tsv (id<TAB>meaning) into the vocab table.

Run from the repo root:  python3 tools/load_persian.py
Adds the `persian` column if it is missing. Wording is neutral Persian that Dari and
Iranian readers both understand; where the everyday words differ both are given
(e.g. "بیمارستان، شفاخانه")."""
import glob, os, sqlite3, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
db = sqlite3.connect(os.path.join(ROOT, "backend", "data", "jlpt_vocab.sqlite"))
cols = [r[1] for r in db.execute("PRAGMA table_info(vocab)")]
if "persian" not in cols:
    db.execute("ALTER TABLE vocab ADD COLUMN persian TEXT")
n = 0
for path in sorted(glob.glob(os.path.join(ROOT, "data", "persian", "N?.tsv"))):
    level = os.path.basename(path)[:2]
    for line in open(path, encoding="utf-8"):
        num, _, fa = line.rstrip("\n").partition("\t")
        if num and fa:
            n += db.execute("UPDATE vocab SET persian=? WHERE id=?", (fa.strip(), f"{level}-{num}")).rowcount
db.commit()
missing = db.execute("SELECT COUNT(*) FROM vocab WHERE persian IS NULL OR persian=''").fetchone()[0]
print(f"updated {n}, missing {missing}")
sys.exit(1 if missing else 0)
