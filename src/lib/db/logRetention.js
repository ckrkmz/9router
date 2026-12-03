import { getDiskLevel } from "../diskSpace.js";
import { BODY_FIELDS } from "../observability/logPrivacy.js";
import { LOG_RETENTION_INTERVAL_MS, MAX_LOG_RETENTION_DAYS, MIN_LOG_RETENTION_DAYS } from "../../shared/constants/logStorage.js";
import { parseJson } from "./helpers/jsonCol.js";

export const DAY_MS = 86400000;
const BATCH_SIZE = 5000;
const SAVE_IF_CHANGED = { saveOnlyIfChanged: true };
const BODY_PATHS = BODY_FIELDS.map(field => `$.${field}`);
const LOG_TABLES = [
  ["usageHistory", "timestamp"], ["usageDaily", "dateKey"],
  ["requestDetails", "timestamp"], ["auditLog", "timestamp"],
];

export const validRetention = days => Number.isSafeInteger(days) &&
  days >= MIN_LOG_RETENTION_DAYS && days <= MAX_LOG_RETENTION_DAYS;

export function logRetentionDays(days) {
  return Number.isInteger(days)
    ? Math.min(MAX_LOG_RETENTION_DAYS, Math.max(MIN_LOG_RETENTION_DAYS, days))
    : MAX_LOG_RETENTION_DAYS;
}

export function activeDebugUntil(db, now = Date.now()) {
  const until = db.get("SELECT json_extract(data, '$.debugBodyLoggingUntil') AS until FROM settings WHERE id=1")?.until;
  return typeof until === "string" && Date.parse(until) > now ? until : null;
}

// End or replace a live capture window without extending previously written bodies.
export function endCaptureWindow(db, now = Date.now()) {
  const old = activeDebugUntil(db, now);
  if (old) db.run("UPDATE requestDetails SET bodyExpiresAt=? WHERE bodyExpiresAt=?",
    [new Date(now + DAY_MS).toISOString(), new Date(Date.parse(old) + DAY_MS).toISOString()]);
}

export function cleanLogs(db, now = Date.now()) {
  const settings = parseJson(db.get("SELECT data FROM settings WHERE id=1")?.data, null);
  const cutoff = new Date(now - logRetentionDays(settings?.auditRetentionDays) * DAY_MS);
  const timestamp = cutoff.toISOString();
  // Daily aggregates use local dates; keep the day that overlaps the cutoff.
  const dateKey = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, "0")}-${String(cutoff.getDate()).padStart(2, "0")}`;
  // Quotas and budget balances use apiKeys and budgetReservations, independent of these logs.
  for (const [table, column] of LOG_TABLES) {
    db.run(`DELETE FROM ${table} WHERE rowid IN (
      SELECT rowid FROM ${table} WHERE ${column} < ? ORDER BY ${column} LIMIT ?
    )`, [column === "dateKey" ? dateKey : timestamp, BATCH_SIZE], SAVE_IF_CHANGED);
  }

  let critical = false;
  try { critical = getDiskLevel() === "critical"; } catch { /* run normal expiry if space is unknown */ }
  const bodyFilter = critical ? "bodyExpiresAt IS NOT NULL" : "bodyExpiresAt <= ?";
  db.run(`UPDATE requestDetails SET data=json_remove(data,${BODY_PATHS.map(() => "?").join(",")}),
    bodyExpiresAt=NULL WHERE rowid IN (
      SELECT rowid FROM requestDetails WHERE ${bodyFilter} ORDER BY bodyExpiresAt LIMIT ?
    )`, [...BODY_PATHS, ...(critical ? [] : [new Date(now).toISOString()]), BATCH_SIZE], SAVE_IF_CHANGED);
}

export function startLogMaintenance(db) {
  const run = () => {
    try { cleanLogs(db); } catch { console.warn("[logs] Retention cleanup failed"); }
  };
  run();
  const timer = setInterval(run, LOG_RETENTION_INTERVAL_MS);
  timer.unref?.();
  return timer;
}
