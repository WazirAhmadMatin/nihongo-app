"""Put a daily backup (nihongo_backup_<date>.jsonl.gz, from the bot's chat) into a new, empty database.

    python tools/restore_backup.py <file>

It asks for the database's address (postgresql://…), so the password stays out of the shell's history;
RESTORE_URL in the environment works too, and `sqlite:<path>` makes a local file to look into.
DATABASE_URL is never used, and a database that already has users is refused.
"""
import getpass, os, sys
from pathlib import Path


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    data = Path(sys.argv[1]).read_bytes()
    url = (os.environ.get("RESTORE_URL") or getpass.getpass("Address of the new, empty database: ")).strip()
    if url.startswith("sqlite:"):
        os.environ.update(DATABASE_URL="", USER_DB=os.path.abspath(url[7:]))
    elif url.startswith(("postgres://", "postgresql://")):
        os.environ["DATABASE_URL"] = url
    else:
        sys.exit("The address must start with postgresql:// or sqlite:")
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
    import backup
    try:
        counts = backup.restore(data)
    except (ValueError, EOFError, OSError) as e:       # the last two: a file that was cut off or isn't gzip
        sys.exit(f"Nothing was restored. {e}")
    for table, n in counts.items():
        print(f"{n:>8}  {table}")
    print("Restored. Every table has as many rows as the backup.")


if __name__ == "__main__":
    main()
