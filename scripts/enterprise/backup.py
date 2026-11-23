"""Offline configuration and online SQLite backup for a Community Scripts install.

Run locally on the host. Output is confidential; no secrets are printed.
"""
import argparse
import json
import os
from pathlib import Path
import shutil
import sqlite3
import tempfile
from contextlib import closing


def backup(data, unit, package, parent):
    # mkdtemp is exclusive; partial backups never receive a completion marker.
    dest = Path(tempfile.mkdtemp(prefix="9router-", dir=parent))
    with closing(sqlite3.connect((data / "db/data.sqlite").resolve().as_uri() + "?mode=ro", uri=True)) as source:
        with closing(sqlite3.connect(dest / "data.sqlite")) as target:
            source.backup(target, pages=128)
            if target.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise RuntimeError("SQLite integrity check failed")
    for src in (data / ".env", data / "machine-id", unit):
        shutil.copyfile(src, dest / src.name)
    for name in ("model-catalog.json", "model-catalog-raw.json", "key-verifier-pepper"):
        if (data / name).is_file():
            shutil.copyfile(data / name, dest / name)
    (dest / "COMPLETE").write_text(json.loads(package.read_text())["version"] + "\n")
    return dest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("/opt/9router_data"))
    parser.add_argument("--unit", type=Path, default=Path("/etc/systemd/system/9router.service"))
    parser.add_argument("--package", type=Path, default=Path("/usr/lib/node_modules/9router/package.json"))
    parser.add_argument("--parent", type=Path, default=Path("/var/backups"))
    args = parser.parse_args()
    os.umask(0o077)
    print(backup(args.data, args.unit, args.package, args.parent))
