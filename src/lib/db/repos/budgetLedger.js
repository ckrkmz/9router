import { isKeyBudget } from "../../../shared/utils/keyBudget.js";

function micros(input, output, policy) {
  return Number((BigInt(input) * BigInt(policy.inputRate) + BigInt(output) * BigInt(policy.outputRate) + 999999n) / 1000000n);
}

// The INSERT acquires SQLite's writer lock before evaluating either SUM.
// Both outstanding reservations and already settled usage reduce remaining funds.
export function reserveBudget(db, requestId, keyId, policy, maxOutput) {
  if (db.driver === "sql.js") return 503;
  if (!isKeyBudget(policy) || !Number.isSafeInteger(maxOutput) || maxOutput < 1 || maxOutput > 1e8) return 400;
  const tokens = policy.inputTokenCeiling + maxOutput;
  const cost = micros(policy.inputTokenCeiling, maxOutput, policy);
  const snapshot = JSON.stringify(policy);
  const now = new Date().toISOString();
  const result = db.run(`INSERT INTO budgetReservations
    (requestId,keyId,createdAt,state,policy,reservedTokens,reservedMicros)
    SELECT ?,id,?,'pending',?,?,? FROM apiKeys
    WHERE id=? AND isActive=1 AND (expiresAt IS NULL OR expiresAt>?) AND budget=?
    AND NOT EXISTS (SELECT 1 FROM budgetReservations WHERE keyId=apiKeys.id AND state='overrun' AND policy=apiKeys.budget)
    AND (SELECT COALESCE(SUM(COALESCE(inputTokens+outputTokens,reservedTokens)),0) FROM budgetReservations WHERE keyId=apiKeys.id)<=?
    AND (SELECT COALESCE(SUM(COALESCE(actualMicros,reservedMicros)),0) FROM budgetReservations WHERE keyId=apiKeys.id)<=?
    ON CONFLICT(requestId) DO NOTHING`,
    [requestId, now, snapshot, tokens, cost, keyId, now, snapshot, policy.tokenLimit - tokens, policy.costLimitMicros - cost]);
  if (result.changes) return 200;
  if (db.get("SELECT 1 FROM budgetReservations WHERE requestId=?", [requestId])) return 409;
  if (db.get("SELECT 1 FROM budgetReservations WHERE keyId=? AND state='overrun' AND policy=? LIMIT 1", [keyId, snapshot])) return 503;
  return db.get("SELECT 1 FROM apiKeys WHERE id=? AND budget=? AND isActive=1 AND (expiresAt IS NULL OR expiresAt>?)",
    [keyId, snapshot, now]) ? 429 : 403;
}

export function validBudgetUsage(usage) {
  const i = usage?.prompt_tokens, o = usage?.completion_tokens;
  return [i, o].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 1e9) &&
    (usage.total_tokens === undefined || usage.total_tokens === i + o);
}

export function settleBudget(db, requestId, usage) {
  const row = db.get("SELECT policy,reservedTokens FROM budgetReservations WHERE requestId=? AND state='pending'", [requestId]);
  if (!row) return false;
  const i = usage?.prompt_tokens, o = usage?.completion_tokens;
  if (!validBudgetUsage(usage)) {
    return !!db.run("UPDATE budgetReservations SET state='unconfirmed' WHERE requestId=? AND state='pending'", [requestId]).changes;
  }
  const policy = JSON.parse(row.policy);
  const state = i > policy.inputTokenCeiling || o > row.reservedTokens - policy.inputTokenCeiling ? "overrun" : "settled";
  return !!db.run(`UPDATE budgetReservations SET state=?,inputTokens=?,outputTokens=?,actualMicros=?
    WHERE requestId=? AND state='pending'`, [state, i, o, micros(i, o, policy), requestId]).changes;
}

export function getBudgetBalance(db, keyId) {
  const key = db.get("SELECT budget FROM apiKeys WHERE id=?", [keyId]);
  if (!key) return null;
  const budget = key.budget && JSON.parse(key.budget);
  const totals = db.get(`SELECT COUNT(*) AS requests,
    COUNT(CASE WHEN actualMicros IS NULL THEN 1 END) AS holds,
    COALESCE(SUM(CASE WHEN actualMicros IS NULL THEN reservedTokens END),0) AS heldTokens,
    COALESCE(SUM(CASE WHEN actualMicros IS NULL THEN reservedMicros END),0) AS heldMicros,
    COALESCE(SUM(inputTokens+outputTokens),0) AS usedTokens, COALESCE(SUM(actualMicros),0) AS usedMicros
    FROM budgetReservations WHERE keyId=?`, [keyId]);
  return { budget, ...totals,
    remainingTokens: budget ? Math.max(0, budget.tokenLimit - totals.usedTokens - totals.heldTokens) : null,
    remainingMicros: budget ? Math.max(0, budget.costLimitMicros - totals.usedMicros - totals.heldMicros) : null };
}
