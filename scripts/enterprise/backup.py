"""Offline configuration and online SQLite backup for a Community Scripts install.

Run locally on the host. Output is confidential; no secrets are printed.

--no-secrets (used by the release updater) leaves the key-encryption-key, .env,
key-verifier-pepper and machine-id out of the backup. The database is still checked
against the live KEK, so restoring it on the same host works; for a full restore
elsewhere keep an offline copy of those files.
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


def backup(data, unit, package, parent, secrets=True):
    try:
        dest = _backup(data, unit, package, parent, secrets)
    except Exception:
        record_status(data, "failed")
        raise
    record_status(data, "ok")
    return dest


def record_status(data, status):
    # Atomic replacement: readers never mistake a partial write for recovery.
    owner = data.stat()
    with tempfile.NamedTemporaryFile(mode="w", dir=data, delete=False) as stream:
        tmp = Path(stream.name)
        try:
            json.dump({"status": status}, stream)
            stream.flush()
            os.fchmod(stream.fileno(), 0o600)
            if (os.geteuid(), os.getegid()) != (owner.st_uid, owner.st_gid):
                os.fchown(stream.fileno(), owner.st_uid, owner.st_gid)
            os.replace(tmp, data / "backup-status.json")
        except BaseException:
            tmp.unlink(missing_ok=True)
            raise


def open_source(data):
    # SQLite can create WAL and SHM files on the first read, even in mode=ro.
    # Open the read transaction as the app user so these files have the right owner.
    owner = data.stat()
    uid, gid = os.geteuid(), os.getegid()
    source = None
    try:
        if uid == 0:
            os.setegid(owner.st_gid)
            os.seteuid(owner.st_uid)
        source = sqlite3.connect((data / "db/data.sqlite").resolve().as_uri() + "?mode=ro", uri=True)
        source.execute("BEGIN")
        source.execute("PRAGMA schema_version").fetchone()
        return source
    except BaseException:
        if source is not None:
            source.close()
        raise
    finally:
        if uid == 0:
            os.seteuid(uid)
            os.setegid(gid)


def _backup(data, unit, package, parent, secrets):
    # mkdtemp is exclusive; partial backups never receive a completion marker.
    dest = Path(tempfile.mkdtemp(prefix="9router-", dir=parent))
    with closing(open_source(data)) as source:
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
        key = kek.read_bytes()
        if len(key) != 32 or (needs_kek and (not expected or not hmac.compare_digest(
                hmac.digest(key, b"9router:gateway-kek-check:v1", "sha256").hex(), expected[0]))):
            raise RuntimeError("Invalid gateway encryption key; restore it from backup")
        if secrets:
            shutil.copyfile(kek, dest / kek.name)
            (dest / kek.name).chmod(0o600)
    shutil.copyfile(unit, dest / unit.name)
    for name in ("model-catalog.json", "model-catalog-raw.json"):
        if (data / name).is_file():
            shutil.copyfile(data / name, dest / name)
    if secrets:
        for name in (".env", "machine-id"):
            shutil.copyfile(data / name, dest / name)
        if (data / "key-verifier-pepper").is_file():
            shutil.copyfile(data / "key-verifier-pepper", dest / "key-verifier-pepper")
    else:
        (dest / "SECRETS-NOT-INCLUDED").write_text(
            "key-encryption-key, .env, key-verifier-pepper and machine-id are not in this backup.\n"
            "The database matched the live key-encryption-key in DATA_DIR when it was taken.\n")
    (dest / "COMPLETE").write_text(json.loads(package.read_text())["version"] + "\n")
    return dest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("/opt/9router_data"))
    parser.add_argument("--unit", type=Path, default=Path("/etc/systemd/system/9router.service"))
    parser.add_argument("--package", type=Path, default=Path("/usr/lib/node_modules/9router/package.json"))
    parser.add_argument("--parent", type=Path, default=Path("/var/backups"))
    parser.add_argument("--no-secrets", action="store_true",
                        help="leave the KEK, .env, pepper and machine-id out of the backup")
    args = parser.parse_args()
    os.umask(0o077)
    print(backup(args.data, args.unit, args.package, args.parent, secrets=not args.no_secrets))
