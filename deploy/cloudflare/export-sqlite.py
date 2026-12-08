"""Write a D1 import from a consistent MaiPick SQLite snapshot."""

import argparse
import base64
import gzip
import json
import sqlite3
from pathlib import Path


def add_payload(out, table, owner, content):
    part_table = {"collections": "collection_parts", "shares": "share_parts"}[table]
    for part, start in enumerate(range(0, len(content), 100_000)):
        section = content[start:start + 100_000]
        for offset in range(0, len(section), 6_000):
            text = literal(section[offset:offset + 6_000])
            identity = literal(owner)
            if offset == 0:
                out.write(f"INSERT INTO {part_table} VALUES ({identity}, {part}, {text});\n")
            else:
                out.write(f"UPDATE {part_table} SET content = content || {text} "
                          f"WHERE owner_id = {identity} AND part = {part};\n")


def literal(value):
    if value is None:
        return "NULL"
    if isinstance(value, int):
        return str(value)
    return "'" + value.replace("'", "''") + "'"


def prepare_content(content):
    if len(content) < 4096:
        return content
    compressed = "~" + base64.b64encode(gzip.compress(content.encode("utf-8"), compresslevel=4, mtime=0)).decode("ascii")
    return compressed if len(compressed) < len(content) else content


def export(snapshot, output, schema):
    if not snapshot.is_file():
        raise ValueError("SQLite snapshot does not exist")
    with sqlite3.connect(snapshot.resolve().as_uri() + "?mode=ro", uri=True) as db:
        if db.execute("PRAGMA quick_check").fetchone() != ("ok",) or db.execute("PRAGMA foreign_key_check").fetchone():
            raise ValueError("SQLite snapshot failed validation")
        with output.open("x", encoding="utf-8", newline="\n") as out:
            out.write(schema.read_text(encoding="utf-8"))
            counts = dict.fromkeys(("accounts", "sessions", "collections", "shares"), 0)
            for table in counts:
                for row in db.execute(f"SELECT * FROM {table}"):
                    values = list(row)
                    content = prepare_content(values[-2]) if table in ("collections", "shares") else None
                    large = content is not None and len(content.encode("utf-8")) > 40_000
                    if large:
                        values[-2] = "@import"
                    elif content is not None:
                        values[-2] = content
                    out.write(f"INSERT INTO {table} VALUES ({', '.join(map(literal, values))});\n")
                    if large:
                        add_payload(out, table, row[0], content)
                    counts[table] += 1
            return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    schema = Path(__file__).with_name("schema.sql")
    print(json.dumps(export(args.snapshot, args.output, schema)))
