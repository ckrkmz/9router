import { getAdapter } from "../db/driver.js";
import { readSources, readProbes } from "./sources.js";
import { reconcile, drain } from "./store.js";

const interval = 60_000;
const timerKey = Symbol.for("9router.notifications.timer");

export function startNotifications() {
  if (globalThis[timerKey]) return;
  let running = false;
  globalThis[timerKey] = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const db = await getAdapter();
      const now = Date.now();
      // Shared SQLite lease also covers overlapping standalone workers.
      const lock = db.run(`INSERT INTO _meta(key,value) VALUES('notificationTick',?)
        ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE CAST(value AS INTEGER)<=?`,
        [String(now), now - interval + 100]);
      if (!lock.changes) return;
      const probes = await readProbes();
      db.transaction(() => reconcile(db, { ...readSources(db, now), ...probes }, now));
      await drain(db);
    } catch { console.warn("[notifications] Evaluation failed"); }
    finally { running = false; }
  }, interval);
  globalThis[timerKey].unref?.();
}
