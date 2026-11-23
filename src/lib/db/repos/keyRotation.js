import { randomBytes } from "node:crypto";
import { generateApiKeyWithMachine } from "../../../shared/utils/apiKey.js";
import { keyVerifier } from "../helpers/keyVerifier.js";
import { fingerprint } from "../helpers/usageFingerprint.js";

export function rotateKey(db, id, expectedVersion) {
  if (db.driver === "sql.js") return { status: 503 };
  const previous = db.get("SELECT key, machineId, key_version FROM apiKeys WHERE id=?", [id]);
  if (!previous) return { status: 404 };
  if (previous.key_version !== expectedVersion) return { status: 409 };
  return db.transaction(() => {
    const key = previous.machineId ? generateApiKeyWithMachine(previous.machineId).key : `sk-${randomBytes(32).toString("hex")}`;
    // First SQL statement takes the writer lock and checks the caller's version.
    const changed = db.run("UPDATE apiKeys SET key=?, key_verifier=?, key_version=key_version+1 WHERE id=? AND key_version=? AND key=?",
      [key, keyVerifier(key), id, expectedVersion, previous.key]);
    if (!changed.changes) return { status: 409 };
    db.run("INSERT INTO retiredKeyFingerprints(fingerprint,keyId) VALUES(?,?)", [fingerprint(previous.key), id]);
    return { status: 200, id, key, keyVersion: expectedVersion + 1 };
  });
}
