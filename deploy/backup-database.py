"""Take and verify an online backup of the MaiPick SQLite database."""

from contextlib import closing
import os
from pathlib import Path
import sqlite3
import sys
from tempfile import TemporaryDirectory


def backup(source, destination):
    source = Path(source).resolve(strict=True)
    destination = Path(destination).resolve()
    if destination == source or destination.exists():
        raise FileExistsError(destination)
    os.umask(0o077)
    destination.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with TemporaryDirectory(dir=destination.parent) as folder:
        staged = Path(folder) / "backup.sqlite"
        with closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True)) as database:
            with closing(sqlite3.connect(staged)) as copy:
                database.backup(copy)
                if copy.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                    raise ValueError("SQLite backup integrity check failed")
        os.link(staged, destination)
    print(f"SQLite backup verified: {destination}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Use: python backup-database.py SOURCE.sqlite DESTINATION.sqlite")
    backup(*sys.argv[1:])
