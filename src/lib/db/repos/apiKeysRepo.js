import { v4 as uuidv4 } from "uuid";
import { requestLimits } from "../../../shared/utils/requestWindows.js";
import { admitKey } from "./keyAdmission.js";
import { getAdapter } from "../driver.js";
import { keyAccessFromColumns, keyAccessToColumns } from "@/shared/utils/keyAccess.js";

function rowToKey(row) {
  if (!row) return null;
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    machineId: row.machineId,
    isActive: row.isActive === 1 || row.isActive === true,
    createdAt: row.createdAt,
    budget: row.budget ? JSON.parse(row.budget) : null,
    ...requestLimits(row),
    expiresAt: row.expiresAt ?? null,
    access: keyAccessFromColumns(row.accessRestricted, row.accessAllow),
  };
}

export async function getApiKeys() {
  const db = await getAdapter();
  const rows = db.all(`SELECT * FROM apiKeys ORDER BY createdAt ASC`);
  return rows.map(rowToKey);
}

export async function getApiKeySummaries() {
  const db = await getAdapter();
  return db.all("SELECT id, name, isActive, createdAt, expiresAt FROM apiKeys ORDER BY createdAt ASC")
    .map(row => ({ ...row, isActive: Boolean(row.isActive) }));
}

export async function getApiKeyById(id) {
  const db = await getAdapter();
  const row = db.get(`SELECT * FROM apiKeys WHERE id = ?`, [id]);
  return rowToKey(row);
}

// Used by the /v1 handlers to read the presented key's access settings.
export async function getApiKeyByKey(key) {
  if (!key) return null;
  const db = await getAdapter();
  const row = db.get(`SELECT * FROM apiKeys WHERE key = ?`, [key]);
  return rowToKey(row);
}

export async function createApiKey(name, machineId, policy = {}) {
  if (!machineId) throw new Error("machineId is required");
  const db = await getAdapter();
  const { generateApiKeyWithMachine } = await import("@/shared/utils/apiKey");
  const result = generateApiKeyWithMachine(machineId);
  const cols = keyAccessToColumns(policy.access);
  const apiKey = {
    id: uuidv4(),
    name,
    key: result.key,
    machineId,
    budget: policy.budget ?? null,
    ...requestLimits(policy),
    expiresAt: policy.expiresAt ?? null,
    isActive: true,
    createdAt: new Date().toISOString(),
    access: keyAccessFromColumns(cols.accessRestricted, cols.accessAllow),
  };
  db.run(
    `INSERT INTO apiKeys(id, key, name, machineId, isActive, createdAt, accessRestricted, accessAllow, rpmLimit, hourlyRequestLimit, dailyRequestLimit, monthlyRequestLimit, expiresAt, budget) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [apiKey.id, apiKey.key, apiKey.name, apiKey.machineId, 1, apiKey.createdAt, cols.accessRestricted, cols.accessAllow, apiKey.rpmLimit, apiKey.hourlyRequestLimit, apiKey.dailyRequestLimit, apiKey.monthlyRequestLimit, apiKey.expiresAt, apiKey.budget ? JSON.stringify(apiKey.budget) : null]
  );
  return apiKey;
}

export async function updateApiKey(id, data) {
  const db = await getAdapter();
  let result = null;
  db.transaction(() => {
    const row = db.get(`SELECT * FROM apiKeys WHERE id = ?`, [id]);
    if (!row) return;
    const merged = { ...rowToKey(row), ...data };
    const cols = keyAccessToColumns(merged.access);
    db.run(
      `UPDATE apiKeys SET key = ?, name = ?, machineId = ?, isActive = ?, accessRestricted = ?, accessAllow = ?, rpmLimit = ?, hourlyRequestLimit = ?, dailyRequestLimit = ?, monthlyRequestLimit = ?, expiresAt = ?, budget = ? WHERE id = ?`,
      [merged.key, merged.name, merged.machineId, merged.isActive ? 1 : 0, cols.accessRestricted, cols.accessAllow, merged.rpmLimit, merged.hourlyRequestLimit, merged.dailyRequestLimit, merged.monthlyRequestLimit, merged.expiresAt, merged.budget ? JSON.stringify(merged.budget) : null, id]
    );
    result = rowToKey(db.get(`SELECT * FROM apiKeys WHERE id = ?`, [id]));
  });
  return result;
}

export async function deleteApiKey(id) {
  const db = await getAdapter();
  const res = db.run(`DELETE FROM apiKeys WHERE id = ?`, [id]);
  return (res?.changes ?? 0) > 0;
}

export async function validateApiKey(key) {
  const db = await getAdapter();
  const row = db.get(`SELECT isActive FROM apiKeys WHERE key = ? AND (expiresAt IS NULL OR expiresAt > ?)`, [key, new Date().toISOString()]);
  if (!row) return false;
  return row.isActive === 1 || row.isActive === true;
}

export async function admitApiKey(key, pathname) {
  return admitKey(await getAdapter(), key, Date.now(), pathname);
}
