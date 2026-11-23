import { beforeAll, afterAll, it, expect, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { once } from "node:events";
import { Worker } from "node:worker_threads";
import { admitKey } from "../../src/lib/db/repos/keyAdmission.js";
import { validateKeyPolicy } from "../../src/shared/utils/keyPolicy.js";

let repo, db, guard, create, update, dir;
const old = process.env.DATA_DIR;
const now = Date.UTC(2030, 1, 1);
beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "router-policy-"));
  process.env.DATA_DIR = dir;
  vi.resetModules();
  repo = await import("@/lib/db/index.js");
  db = await (await import("@/lib/db/driver.js")).getAdapter();
  ({ proxy: guard } = await import("@/dashboardGuard.js"));
  ({ POST: create } = await import("@/app/api/keys/route.js"));
  ({ PUT: update } = await import("@/app/api/keys/[id]/route.js"));
});
afterAll(() => {
  db?.close(); delete global._dbAdapter;
  if (old === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = old;
  fs.rmSync(dir, { recursive: true, force: true });
});
const body = (data) => ({ json: async () => data });
function request(key, method = "POST", pathname = "/v1/chat/completions") {
  const nextUrl = new URL(pathname, "http://localhost");
  return { method, nextUrl, url: nextUrl.href, headers: new Headers({ authorization: "Bearer " + key }), cookies: { get: () => undefined } };
}
it("rejects invalid policies before writing the key", async () => {
  for (const policy of [{ rpmLimit: 0 }, { rpmLimit: 0.5 }, { rpmLimit: "4" }, { expiresAt: "2030-02-30T00:00:00Z" }]) {
    expect((await create(body({ name: "invalid", ...policy }))).status).toBe(400);
  }
  expect(await repo.getApiKeys()).toHaveLength(0);
  expect(validateKeyPolicy({ expiresAt: "2030-02-01T00:00:00Z" }).value.expiresAt).toBe("2030-02-01T00:00:00.000Z");
});
it("enforces API-created policy before forwarding on different public routes, with no POST charge for discovery", async () => {
  const res = await create(body({ name: "fixture", rpmLimit: 2 }));
  expect(res.status).toBe(201);
  const { key, id } = await res.json();
  expect((await guard(request(key, "GET", "/v1/models"))).status).toBe(200);
  expect((await guard(request(key))).status).toBe(200);
  expect((await guard(request(key, "POST", "/responses"))).status).toBe(200);
  const denied = await guard(request(key, "POST", "/api/v1beta/models/test:streamGenerateContent"));
  expect(denied.status).toBe(429);
  expect(Number(denied.headers.get("retry-after"))).toBeGreaterThan(0);
  expect(await denied.text()).not.toContain(key);
  expect((await update(body({ expiresAt: "2020-01-01T00:00:00Z" }), { params: { id } })).status).toBe(200);
  expect((await guard(request(key))).status).toBe(401);
  expect((await guard(request(key, "GET", "/v1/models"))).status).toBe(401);
  expect(await repo.validateApiKey(key)).toBe(false);
  const dump = await repo.exportDb();
  await repo.importDb(dump);
  expect(await repo.validateApiKey(key)).toBe(false);
  expect((await repo.getApiKeyById(id)).rpmLimit).toBe(2);
  expect((await update(body({ expiresAt: null, rpmLimit: null }), { params: { id } })).status).toBe(200);
  expect((await guard(request(key))).status).toBe(200);
});
it("admits exactly seven of forty calls on four independent WAL connections; resets at next UTC minute", async () => {
  const { key } = await repo.createApiKey("workers", "fixture", { rpmLimit: 7 });
  const workers = Array.from({ length: 4 }, () => new Worker(new URL("../fixtures/key-admission-worker.mjs", import.meta.url), {
    workerData: { file: path.join(dir, "db/data.sqlite"), key, now },
  }));
  try {
    await Promise.all(workers.map(w => once(w, "message")));
    const results = Promise.all(workers.map(w => once(w, "message")));
    workers.forEach(w => w.postMessage("start"));
    const statuses = (await results).flat(2);
    expect(statuses.filter(s => s === 200)).toHaveLength(7);
    expect(statuses.filter(s => s === 429)).toHaveLength(33);
    expect(admitKey(db, key, now + 59999)).toEqual({ status: 429, retryAfter: 1 });
    expect(admitKey(db, key, now + 60000).status).toBe(200);
  } finally { await Promise.all(workers.map(w => w.terminate())); }
});
