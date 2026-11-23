import { randomUUID } from "node:crypto";
import { encryptChannel, decryptChannel } from "../db/helpers/keyEncryption.js";
import { defaults, evaluate, severity } from "./rules.js";
import { channelConfig, send } from "./transport.js";

export const inRange = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
export const thresholds = db => JSON.parse(db.get("SELECT value FROM _meta WHERE key='notificationThresholds'")?.value ?? "null") ?? defaults;
export function saveThresholds(db, { minRequests, errorPercent }) {
  if (!inRange(minRequests, 1, 1000000) || !inRange(errorPercent, 1, 100)) throw new Error("Invalid thresholds");
  db.run("INSERT OR REPLACE INTO _meta VALUES('notificationThresholds',?)", [JSON.stringify({ minRequests, errorPercent })]);
}
export async function addChannel(db, input, resolve) {
  if (!inRange(input.perMinute, 1, 120)) throw new Error("Invalid rate limit");
  const config = await channelConfig(input, resolve);
  const id = randomUUID();
  db.run("INSERT INTO notificationChannels(id,kind,config,perMinute) VALUES(?,?,?,?)",
    [id, input.kind, encryptChannel(db, id, input.kind, config), input.perMinute]);
  return id;
}
export function settings(db, now) {
  return { channels: db.all("SELECT id,kind,perMinute FROM notificationChannels ORDER BY rowid"),
    thresholds: thresholds(db), mutes: db.all("SELECT id,type,target,untilAt FROM notificationMutes WHERE untilAt>? ORDER BY untilAt", [now]) };
}
export function addMute(db, { type, target, minutes }, now) {
  if ((!type && !target) || (type && !Object.hasOwn(severity, type)) ||
    (target && !/^(gateway|backup|data|key:[a-f0-9-]{36,64}|connection:[a-f0-9-]{8,32})$/i.test(target))
    || !inRange(minutes, 1, 525600)) throw new Error("Invalid mute");
  db.run("INSERT INTO notificationMutes(type,target,untilAt) VALUES(?,?,?)", [type || null, target || null, now + minutes * 60_000]);
}

export function inbox(db, before = null) {
  return { notifications: db.all(`SELECT id,type,target,label,severity,state,firstAt,lastAt,count,readAt FROM notifications
      WHERE (? IS NULL OR id<?) ORDER BY id DESC LIMIT 100`, [before, before]),
    unread: db.get("SELECT count(*) AS n FROM notifications WHERE readAt IS NULL").n };
}

const muted = (db, type, target, now) => db.get(`SELECT 1 FROM notificationMutes WHERE untilAt>?
  AND (type IS NULL OR type=?) AND (target IS NULL OR target=?) LIMIT 1`, [now, type, target]);

function enqueue(db, row, state, now) {
  db.run(`INSERT INTO notificationDeliveries(channel,event,severity,state,target,at)
    SELECT id,?,?,?,?,? FROM notificationChannels`, [row.type, row.severity, state, row.target, now]);
}

// Incident and outbound transitions commit together. Mutes never generate phantom recoveries.
export function reconcile(db, snapshot, now) {
  db.transaction(() => {
    db.run("DELETE FROM notificationMutes WHERE untilAt<=?", [now]);
    const key = row => row.type + "|" + row.subject;
    const open = new Map(db.all("SELECT id,type,target,subject,severity FROM notifications WHERE state='open'").map(row => [key(row), row]));
    for (const row of evaluate(snapshot, now, thresholds(db))) {
      const prev = open.get(key(row));
      if (prev) {
        db.run("UPDATE notifications SET lastAt=?,count=count+1,label=? WHERE id=?", [now, row.label, prev.id]);
        open.delete(key(row));
      } else if (!muted(db, row.type, row.target, now)) {
        db.run(`INSERT INTO notifications(type,target,subject,label,severity,state,firstAt,lastAt)
          VALUES(?,?,?,?,?,'open',?,?)`, [row.type, row.target, row.subject, row.label, row.severity, now, now]);
        enqueue(db, row, "open", now);
      }
    }
    for (const row of open.values()) {
      if ((row.type === "backup.failed" && snapshot.backup == null) ||
        (row.type === "disk.critical" && snapshot.diskPercent == null)) continue;
      db.run("UPDATE notifications SET state='resolved',lastAt=?,readAt=NULL WHERE id=?", [now, row.id]);
      enqueue(db, row, "resolved", now);
    }
  });
}

// Claim before network I/O: never repeat an ambiguous POST after a crash or timeout.
function claim(db, channel, now, test) {
  return db.transaction(() => {
    const used = db.get("SELECT count(*) AS n FROM notificationDeliveries WHERE channel=? AND attemptedAt>?",
      [channel.id, now - 60_000]).n;
    if (used >= channel.perMinute) return null;
    if (test) db.run(`INSERT INTO notificationDeliveries(channel,event,severity,state,target,at,attemptedAt)
      VALUES(?,'notification.test','info','open','gateway',?,?)`, [channel.id, now, now]);
    if (test) return { event: "notification.test", severity: "info", state: "open", target: "gateway", at: new Date(now).toISOString() };
    const row = db.get(`SELECT d.id,d.event,d.severity,d.state,d.target,d.at FROM notificationDeliveries d
      WHERE d.channel=? AND d.attemptedAt IS NULL AND NOT EXISTS (
        SELECT 1 FROM notificationMutes m WHERE m.untilAt>? AND (m.type IS NULL OR m.type=d.event)
        AND (m.target IS NULL OR m.target=d.target)) ORDER BY d.id LIMIT 1`, [channel.id, now]);
    if (!row) return null;
    db.run("UPDATE notificationDeliveries SET attemptedAt=? WHERE id=?", [now, row.id]);
    return { event: row.event, severity: row.severity, state: row.state, target: row.target, at: new Date(row.at).toISOString() };
  });
}

async function dispatch(db, channel, payload, transport) {
  try { return await transport(channel.kind, decryptChannel(db, channel), payload); }
  catch { return false; }
}
export async function testChannel(db, id, now = Date.now(), transport = send) {
  const channel = db.get("SELECT * FROM notificationChannels WHERE id=?", [id]);
  if (!channel) return 404;
  const payload = claim(db, channel, now, true);
  return !payload ? 429 : await dispatch(db, channel, payload, transport) ? 200 : 502;
}
export async function drain(db, clock = Date.now, transport = send) {
  db.run("DELETE FROM notificationDeliveries WHERE attemptedAt<=?", [clock() - 60_000]);
  await Promise.all(db.all("SELECT * FROM notificationChannels").map(async channel => {
    for (let n = 0; n < channel.perMinute; n++) {
      const row = claim(db, channel, clock(), false);
      if (!row) break;
      await dispatch(db, channel, row, transport);
    }
  }));
}
