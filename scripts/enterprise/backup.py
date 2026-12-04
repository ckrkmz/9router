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
import stat
import tempfile
import uuid
from contextlib import closing, contextmanager


def backup(data, unit, package, parent, secrets=True):
    with open_data_dir(data) as directory:
        try:
            dest = _backup(directory, unit, package, parent, secrets)
        except Exception:
            record_status(directory, "failed")
            raise
        record_status(directory, "ok")
        return dest


@contextmanager
def open_data_dir(data):
    flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
    fd = os.open("/", flags)
    try:
        for part in Path(os.path.abspath(data)).parts[1:]:
            child = os.open(part, flags, dir_fd=fd)
            os.close(fd)
            fd = child
        yield fd
    finally:
        os.close(fd)


@contextmanager
def data_file(directory, name, optional=False):
    try:
        fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
    except FileNotFoundError:
        if not optional:
            raise
        yield None
        return
    with os.fdopen(fd, "rb") as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise ValueError(f"Unsafe backup source: {name}")
        yield stream


def record_status(directory, status):
    # Atomic replacement: readers never mistake a partial write for recovery.
    owner = os.fstat(directory)
    tmp = ".backup-status." + uuid.uuid4().hex
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=directory)
    try:
        with os.fdopen(fd, "w") as stream:
            json.dump({"status": status}, stream)
            stream.flush()
            os.fchmod(stream.fileno(), 0o600)
            if (os.geteuid(), os.getegid()) != (owner.st_uid, owner.st_gid):
                os.fchown(stream.fileno(), owner.st_uid, owner.st_gid)
            os.fsync(stream.fileno())
            os.replace(tmp, "backup-status.json", src_dir_fd=directory, dst_dir_fd=directory)
    finally:
        try:
            os.unlink(tmp, dir_fd=directory)
        except FileNotFoundError:
            pass


def open_source(directory):
    # SQLite can create WAL and SHM files on the first read, even in mode=ro.
    # Open the read transaction as the app user so these files have the right owner.
    owner = os.fstat(directory)
    uid, gid = os.geteuid(), os.getegid()
    groups = os.getgroups()
    source = None
    db_dir = None
    try:
        if uid == 0:
            os.setgroups([])
            os.setegid(owner.st_gid)
            os.seteuid(owner.st_uid)
        db_dir = os.open("db", os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=directory)
        with data_file(db_dir, "data.sqlite"):
            source = sqlite3.connect(f"file:/proc/self/fd/{db_dir}/data.sqlite?mode=ro", uri=True)
        source.execute("BEGIN")
        source.execute("PRAGMA schema_version").fetchone()
        return source
    except BaseException:
        if source is not None:
            source.close()
        raise
    finally:
        if db_dir is not None:
            os.close(db_dir)
        if uid == 0:
            os.seteuid(uid)
            os.setegid(gid)
            os.setgroups(groups)


def _backup(directory, unit, package, parent, secrets):
    # mkdtemp is exclusive; partial backups never receive a completion marker.
    dest = Path(tempfile.mkdtemp(prefix="9router-", dir=parent))
    with closing(open_source(directory)) as source:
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
    with data_file(directory, "key-encryption-key", optional=not needs_kek) as stream:
        if stream is not None:
            key = stream.read(33)
            if len(key) != 32 or (needs_kek and (not expected or not hmac.compare_digest(
                    hmac.digest(key, b"9router:gateway-kek-check:v1", "sha256").hex(), expected[0]))):
                raise RuntimeError("Invalid gateway encryption key; restore it from backup")
            if secrets:
                (dest / "key-encryption-key").write_bytes(key)
    shutil.copyfile(unit, dest / unit.name)

    def copy_data_file(name, optional=False):
        with data_file(directory, name, optional) as stream:
            if stream is not None:
                with (dest / name).open("wb") as output:
                    shutil.copyfileobj(stream, output)

    for name in ("model-catalog.json", "model-catalog-raw.json"):
        copy_data_file(name, optional=True)
    if secrets:
        for name in (".env", "machine-id"):
            copy_data_file(name)
        copy_data_file("key-verifier-pepper", optional=True)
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
