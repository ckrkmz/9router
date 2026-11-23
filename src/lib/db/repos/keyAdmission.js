import { REQUEST_WINDOWS as windows } from "../../../shared/utils/requestWindows.js";
import { findVerifiedKey } from "../helpers/keyVerifier.js";

const valid = "key_verifier = ? AND isActive = 1 AND (expiresAt IS NULL OR expiresAt > ?)";
const allowedBudgetPath = p => p === "/api/v1/chat/completions" || p === "/v1/chat/completions";
const checkedColumns = ["budget", ...windows.flatMap(w => [w.limit, w.bucket, w.used])].join(", ");
const lookupSql = `SELECT ${checkedColumns} FROM apiKeys WHERE ${valid}`;

// One SQLite UPDATE consumes all enabled windows or none. Older windows are
// rolled forward lazily; an out-of-order timestamp cannot rewind a counter.
const consumeSql = `UPDATE apiKeys SET ${windows.map(w => `
  ${w.used} = CASE WHEN ${w.limit} IS NULL THEN ${w.used} WHEN ${w.bucket}=period.${w.name}Id THEN ${w.used}+1 ELSE 1 END,
  ${w.bucket} = CASE WHEN ${w.limit} IS NULL THEN ${w.bucket} ELSE period.${w.name}Id END`).join(", ")}
  FROM (SELECT ${windows.map(w => `? AS ${w.name}Id`).join(", ")}) AS period
  WHERE ${valid} AND (budget IS NULL OR ?) AND (${windows.map(w => `${w.limit} IS NOT NULL`).join(" OR ")})
  AND ${windows.map(w => `(${w.limit} IS NULL OR ${w.bucket}<period.${w.name}Id OR
    (${w.bucket}=period.${w.name}Id AND ${w.used}<${w.limit}))`).join(" AND ")}`;

function fastDecision(row, budgetPath) {
  if (!row) return { status: 401 };
  if (row.budget && !budgetPath) return { status: 403 };
  if (windows.every(w => row[w.limit] == null)) return { status: 200 };
  return null;
}

export function admitKey(db, key, now = Date.now(), pathname) {
  const stamp = new Date(now).toISOString();
  const budgetPath = allowedBudgetPath(pathname);
  const verified = findVerifiedKey(db, key);
  if (verified?.isActive !== 1 || (verified.expiresAt != null && verified.expiresAt <= stamp)) return { status: 401 };
  const verifier = verified.key_verifier;
  const decision = fastDecision(verified, budgetPath);
  if (decision) return decision;
  if (db.driver === "sql.js") return { status: 503 };

  return db.transaction(() => {
    // First statement in the transaction is a write, not a snapshot read.
    if (db.run(consumeSql, [...windows.map(w => w.at(now)), verifier, stamp, Number(budgetPath)]).changes) return { status: 200 };
    const row = db.get(lookupSql, [verifier, stamp]);
    const changed = fastDecision(row, budgetPath);
    if (changed) return changed;
    const blocked = windows.filter(w => row[w.limit] !== null &&
      (row[w.bucket] > w.at(now) || (row[w.bucket] === w.at(now) && row[w.used] >= row[w.limit])));
    // The client can retry only when *all* exhausted windows allow admission.
    const retryAt = Math.max(...blocked.map(w => w.start(row[w.bucket] + Number(row[w.used] >= row[w.limit]))));
    return { status: 429, windows: blocked.map(w => w.name), retryAfter: Math.max(1, Math.ceil((retryAt - now) / 1000)) };
  });
}
