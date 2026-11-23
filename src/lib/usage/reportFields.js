import { decryptKey } from "../db/helpers/keyEncryption.js";
import { fingerprint } from "../db/helpers/usageFingerprint.js";
import { ERROR_CATEGORY } from "open-sse/config/inferenceErrors.js";

// Free-text names may themselves contain email addresses, gateway keys or fingerprints.
export function publicText(value) {
  return typeof value === "string" && value.length <= 256 &&
    !/(?:[^\s@]+@[^\s@]+|sk-[a-z\d]|usage:|bearer\s|:\/\/)/i.test(value) ? value : null;
}

export function keyDirectory(db) {
  const keys = new Map();
  for (const row of db.all("SELECT id,name,key_version,key_ciphertext FROM apiKeys")) {
    const raw = decryptKey(db, row);
    if (raw) keys.set(fingerprint(raw), { id: publicText(row.id), name: publicText(row.name) });
  }
  for (const row of db.all(`SELECT h.fingerprint,k.id,k.name FROM retiredKeyFingerprints h
      JOIN apiKeys k ON k.id=h.keyId`)) {
    keys.set(row.fingerprint, { id: publicText(row.id), name: publicText(row.name) });
  }
  return keys;
}

export function connectionName(provider, id) {
  if (!id || !publicText(id) || !/^[\w-]+$/.test(id)) return null;
  return (publicText(provider) ?? "Unknown") + " · " + id.slice(0, 8);
}

export const failed = "CASE WHEN coalesce(status,'ok') IN ('ok','success') THEN 0 ELSE 1 END";
export const tokens = "(coalesce(promptTokens,0) + coalesce(completionTokens,0))";
export const category = `CASE WHEN json_extract(meta,'$.errorCategory') IN
  (${Object.values(ERROR_CATEGORY).map(v => "'" + v + "'").join(",")}) THEN json_extract(meta,'$.errorCategory') END`;
export const numeric = (col, path) => `CASE WHEN json_type(${col}, '$.${path}') IN ('integer','real')
  AND json_extract(${col}, '$.${path}') >= 0 THEN json_extract(${col}, '$.${path}') END`;
export const latency = numeric("meta", "latencyMs");
