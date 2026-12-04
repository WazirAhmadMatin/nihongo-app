"""Load the Persian text into the vocab table.

  data/persian/N?.tsv           id<TAB>meaning           -> column `persian`
  data/persian_examples/N?.tsv  id<TAB>example sentence  -> column `example_fa`

Run from the repo root:  python3 tools/load_persian.py
Adds the columns if they are missing. Wording is neutral Persian that Dari and
Iranian readers both understand; where the everyday words differ both are given
(e.g. "بیمارستان، شفاخانه")."""
import glob, os, sqlite3, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
db = sqlite3.connect(os.path.join(ROOT, "backend", "data", "jlpt_vocab.sqlite"))
cols = [r[1] for r in db.execute("PRAGMA table_info(vocab)")]

bad = 0
for folder, column in (("persian", "persian"), ("persian_examples", "example_fa")):
    if column not in cols:
        db.execute(f"ALTER TABLE vocab ADD COLUMN {column} TEXT")
    n = 0
    for path in sorted(glob.glob(os.path.join(ROOT, "data", folder, "N?.tsv"))):
        level = os.path.basename(path)[:2]
        for line in open(path, encoding="utf-8"):
            num, _, fa = line.rstrip("\n").partition("\t")
            if num and fa:
                n += db.execute(f"UPDATE vocab SET {column}=? WHERE id=?",
                                (fa.strip(), f"{level}-{num}")).rowcount
    missing = db.execute(f"SELECT COUNT(*) FROM vocab WHERE {column} IS NULL OR {column}=''").fetchone()[0]
    print(f"{column}: updated {n}, missing {missing}")
    bad += missing
db.commit()
sys.exit(1 if bad else 0)
