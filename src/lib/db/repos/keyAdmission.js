// A read-only fast path for unlimited keys. For limited keys the SQL predicate
// rechecks validity and the current policy under SQLite's writer lock.
export function admitKey(db, key, now = Date.now(), pathname) {
  const stamp = new Date(now).toISOString();
  const valid = "key = ? AND isActive = 1 AND (expiresAt IS NULL OR expiresAt > ?)";
  const lookup = () => db.get(`SELECT rpmLimit, budget FROM apiKeys WHERE ${valid}`, [key, stamp]);
  const row = lookup();
  if (!row) return { status: 401 };
  if (row.budget && !["/api/v1/chat/completions", "/v1/chat/completions"].includes(pathname)) return { status: 403 };
  if (row.rpmLimit === null) return { status: 200 };
  // sql.js keeps an independent memory image per process.
  if (db.driver === "sql.js") return { status: 503 };
  const minute = Math.floor(now / 60000);
  const result = db.run(`UPDATE apiKeys SET
    rpmUsed = CASE WHEN rpmMinute = ? THEN rpmUsed + 1 ELSE 1 END, rpmMinute = ?
    WHERE ${valid} AND rpmLimit IS NOT NULL AND
    (rpmMinute < ? OR (rpmMinute = ? AND rpmUsed < rpmLimit))`,
    [minute, minute, key, stamp, minute, minute]);
  if (result.changes === 1) return { status: 200 };
  const current = lookup();
  if (!current) return { status: 401 };
  if (current.rpmLimit === null) return { status: 200 };
  return { status: 429, retryAfter: Math.ceil(((minute + 1) * 60000 - now) / 1000) };
}
