"""Offline configuration and online SQLite backup for a Community Scripts install.

Run locally on the host. Output is confidential; no secrets are printed.
"""
import argparse
import hmac
import json
import os
from pathlib import Path
import shutil
import sqlite3
import tempfile
from contextlib import closing


def backup(data, unit, package, parent):
    try:
        dest = _backup(data, unit, package, parent)
    except Exception:
        record_status(data, "failed")
        raise
    record_status(data, "ok")
    return dest


def record_status(data, status):
    # Atomic replacement: readers never mistake a partial write for recovery.
    with tempfile.NamedTemporaryFile(mode="w", dir=data, delete=False) as stream:
        json.dump({"status": status}, stream)
    os.replace(stream.name, data / "backup-status.json")


def _backup(data, unit, package, parent):
    # mkdtemp is exclusive; partial backups never receive a completion marker.
    dest = Path(tempfile.mkdtemp(prefix="9router-", dir=parent))
    with closing(sqlite3.connect((data / "db/data.sqlite").resolve().as_uri() + "?mode=ro", uri=True)) as source:
        with closing(sqlite3.connect(dest / "data.sqlite")) as target:
            source.backup(target, pages=128)
            if target.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise RuntimeError("SQLite integrity check failed")
            columns = {r[1] for r in target.execute("PRAGMA table_info(apiKeys)")}
            needs_kek = "key_ciphertext" in columns and target.execute(
                "SELECT 1 FROM apiKeys WHERE key_ciphertext IS NOT NULL LIMIT 1").fetchone()
            if target.execute("SELECT 1 FROM sqlite_master WHERE name='notificationChannels'").fetchone():
                needs_kek = needs_kek or target.execute("SELECT 1 FROM notificationChannels LIMIT 1").fetchone()
            expected = target.execute("SELECT value FROM _meta WHERE key='gatewayKekCheck'").fetchone() if needs_kek else None
    kek = data / "key-encryption-key"
    if needs_kek or kek.exists():
        shutil.copyfile(kek, dest / kek.name)
        (dest / kek.name).chmod(0o600)
        key = (dest / kek.name).read_bytes()
        if len(key) != 32 or (needs_kek and (not expected or not hmac.compare_digest(
                hmac.digest(key, b"9router:gateway-kek-check:v1", "sha256").hex(), expected[0]))):
            raise RuntimeError("Invalid gateway encryption key; restore it from backup")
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
