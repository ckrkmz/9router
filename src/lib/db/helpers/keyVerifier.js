import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDataDir } from "../../dataDir.js";

let pepper;
let pepperDirectory;
function verifierSecret() {
  const configured = process.env.API_KEY_SECRET;
  if (configured && configured !== "endpoint-proxy-api-key-secret") return configured;
  if (pepper && pepperDirectory === process.env.DATA_DIR) return pepper;
  const directory = getDataDir();
  const file = path.join(directory, "key-verifier-pepper");
  try {
    pepper = fs.readFileSync(file);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const temp = file + "." + randomUUID();
    fs.writeFileSync(temp, randomBytes(32), { flag: "wx", mode: 0o600 });
    try {
      // Publish the complete secret once, even during concurrent first boots.
      fs.linkSync(temp, file);
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
    } finally {
      fs.unlinkSync(temp);
    }
    pepper = fs.readFileSync(file);
  }
  if (pepper.length !== 32) {
    pepper = undefined;
    throw new Error("Invalid gateway verifier pepper");
  }
  pepperDirectory = process.env.DATA_DIR;
  return pepper;
}

export function keyVerifier(key) {
  return createHmac("sha256", verifierSecret()).update("9router:gateway-key:v1\0").update(key).digest("hex");
}

export function findVerifiedKey(db, key) {
  // Legacy equality must never accept strings normalized by the DB adapter.
  if (typeof key !== "string" || !key || key.includes("\0")) return null;
  const digest = keyVerifier(key);
  let row = db.get("SELECT * FROM apiKeys WHERE key_verifier=?", [digest]);
  if (!row) {
    const current = db.get("SELECT id, key FROM apiKeys WHERE key=?", [key]);
    if (current?.key !== key) return null;
    // Rotation replaces the raw key too; a stale lookup cannot repair it.
    const { changes } = db.run("UPDATE apiKeys SET key_verifier=? WHERE id=? AND key=? AND key_verifier IS NOT ?",
      [digest, current.id, key, digest]);
    if (changes) console.warn("Repaired gateway key verifier for key id:", current.id);
    row = db.get("SELECT * FROM apiKeys WHERE id=? AND key_verifier=?", [current.id, digest]);
  }
  return row && timingSafeEqual(Buffer.from(digest, "hex"), Buffer.from(row.key_verifier, "hex")) ? row : null;
}
