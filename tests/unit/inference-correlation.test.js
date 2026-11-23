import { it, expect, vi, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const fake = vi.hoisted(() => ({ execute: vi.fn(), budget: vi.fn(), refresh: vi.fn() }));
vi.mock("open-sse/executors/index.js", () => ({ getExecutor: () => ({
  execute: fake.execute, refreshCredentials: fake.refresh, buildUrl: () => "https://fixture.invalid", buildHeaders: () => ({}),
}) }));
vi.mock("open-sse/utils/proxyFetch.js", async original => ({ ...await original(), proxyAwareFetch: fake.budget }));

const dir = mkdtempSync(join(tmpdir(), "inference-correlation-"));
let db, repo, post, first, second;
const provider = "openai-compatible-chat-fixture";
const policy = { provider, model: "model", inputTokenCeiling: 10, tokenLimit: 100, costLimitMicros: 100,
  inputRate: 1000000, outputRate: 2000000, tariffDate: "2026-11-23" };
const usage = { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 };
const upstream = stream => stream ? new Response([
  'data: {"choices":[{"index":0,"delta":{"content":"hello"},"finish_reason":null}]}',
  'data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}',
  'data: '+JSON.stringify({ choices: [], usage }), "data: [DONE]", "",
].join("\n\n"), { headers: { "content-type":"text/event-stream" } }) :
  Response.json({ model: "model", choices: [{ index: 0, message: { role:"assistant", content:"hello" }, finish_reason:"stop" }], usage });
const request = (stream, headers={}) => new Request("http://localhost/v1/chat/completions", { method:"POST", headers,
  body: JSON.stringify({ model: provider+"/model", messages:[{ role:"user", content:"hi" }], stream, max_tokens:5 }) });
const rows = id => db.all("SELECT * FROM usageHistory WHERE requestId=?", [id]);
beforeAll(async () => {
  vi.stubEnv("DATA_DIR", dir);
  db = await (await import("@/lib/db/driver.js")).getAdapter();
  repo = await import("@/lib/db/index.js");
  await repo.updateSettings({ requireApiKey: false, enableObservability: true, observabilityBatchSize: 1 });
  const conn = name => repo.createProviderConnection({ provider, authType:"apikey", name, apiKey:"fake-"+name,
    providerSpecificData:{ apiType:"chat", baseUrl:"https://fixture.invalid" } });
  first = await conn("first"); second = await conn("second");
  post = (await import("@/app/api/v1/chat/completions/route.js")).POST;
}, 30000);
afterAll(() => { db?.close(); delete global._dbAdapter; vi.unstubAllEnvs(); rmSync(dir, { recursive:true, force:true }); });

it("correlates concurrent JSON and SSE, validates separate client IDs and joins request details", async () => {
  fake.execute.mockImplementation(async ({ stream }) => ({ response:upstream(stream), url:"fixture", headers:{}, transformedBody:{} }));
  const responses = await Promise.all([post(request(false, { "X-Request-Id":"client:12345" })), post(request(true, { "X-Request-Id":"bad id!" }))]);
  const ids = responses.map(r => r.headers.get("x-request-id"));
  expect(new Set(ids).size).toBe(2);
  expect(responses.map(r => r.status)).toEqual([200,200]);
  expect(await responses[0].json()).toHaveProperty("choices");
  expect(await responses[1].text()).toContain("[DONE]");
  for (const [i,id] of ids.entries()) {
    expect(id).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
    await vi.waitFor(() => expect(rows(id)).toHaveLength(1));
    const row = rows(id)[0], meta = JSON.parse(row.meta);
    expect(meta).toMatchObject({ finalConnectionId: row.connectionId, attempts:1, fallbacks:0, errorCategory:null });
    expect(meta.clientRequestId).toBe(i ? undefined : "client:12345");
    await vi.waitFor(() => expect(db.get("SELECT id FROM requestDetails WHERE id=?", [id])?.id).toBe(id));
    const history = await (await import("@/app/api/usage/history/route")).GET(new Request("http://localhost/api/usage/history?requestId="+id));
    expect((await history.json()).map(r => r.requestId)).toEqual([id]);
  }
});

it("one usage row after 429 then second connection success", async () => {
  fake.execute.mockImplementation(async ({ credentials,stream }) => ({
    response: credentials.connectionId === first.id ? Response.json({ error:"too many requests" }, { status:429, headers:{"retry-after":"40"} }) : upstream(stream),
    headers:{}, url:"fixture", transformedBody:{},
  }));
  const response = await post(request(false));
  expect(response.status).toBe(200);
  const id = response.headers.get("x-request-id");
  await vi.waitFor(() => expect(rows(id)).toHaveLength(1));
  expect(JSON.parse(rows(id)[0].meta)).toMatchObject({ attempts:2, fallbacks:1, finalConnectionId:second.id, errorCategory:null });
  expect((await repo.getProviderConnectionById(first.id)).lastErrorCategory).toBe("rate_limited");
});

it.each([false,true])("joins settled tariff, usage and reservation for stream=%s", async stream => {
  const key = await repo.createApiKey("fixture","machine", { budget:policy });
  fake.budget.mockResolvedValueOnce(upstream(stream));
  const response = await post(request(stream, { authorization:"Bearer "+key.key }));
  expect(response.status).toBe(200);
  await response.text();
  const id = response.headers.get("x-request-id");
  await vi.waitFor(() => expect(rows(id)).toHaveLength(1));
  expect(db.get("SELECT state,actualMicros FROM budgetReservations WHERE requestId=?", [id])).toMatchObject({ state:"settled", actualMicros:7 });
  expect(rows(id)[0].cost).toBe(7e-6);
});

it("correlates a rejected request without trusting the supplied ID", async () => {
  const response = await post(request(false,{authorization:"Bearer wrong", "X-Request-Id":"client.invalid"}));
  expect(response.status).toBe(401);
  const id=response.headers.get("x-request-id");
  expect(id).toBeTruthy(); expect(id).not.toBe("client.invalid");
  expect(rows(id)[0].status).toBe("error");
});

it.each([
  [{ error: "invalid_grant" }, "auth_invalid", "needs_reauth"],
  [new Error("refresh_token_reused"), "auth_invalid", "needs_reauth"],
  [new TypeError("fetch failed"), "network", "degraded"],
  [new Error("ETIMEDOUT"), "timeout", "degraded"],
  [{ status: 503 }, "upstream_error", "degraded"],
  [new Error("unexpected failure"), "auth_expired", "degraded"],
  [null, "auth_expired", "degraded"],
])("records OAuth refresh outcome %j as %s with state %s", async (outcome, category, state) => {
  const oauth = await repo.createProviderConnection({ provider, authType: "oauth", name: "fixture OAuth",
    accessToken: "fixture-access", refreshToken: "fixture-refresh", providerSpecificData: { apiType: "chat", baseUrl: "https://fixture.invalid" } });
  await repo.updateProviderConnection(first.id, { isActive: false });
  await repo.updateProviderConnection(second.id, { isActive: false });
  fake.refresh.mockReset();
  if (outcome instanceof Error) fake.refresh.mockRejectedValue(outcome);
  else fake.refresh.mockResolvedValue(outcome);
  fake.execute.mockResolvedValue({ response: Response.json({ error: "unauthorized" }, { status: 401 }), headers: {}, url: "fixture" });
  const response = await post(request(false));
  expect(response.ok).toBe(false);
  expect(fake.refresh).toHaveBeenCalled();
  expect(JSON.parse(rows(response.headers.get("x-request-id"))[0].meta).errorCategory).toBe(category);
  const { providerHealth } = await import("@/lib/observability/providerHealth.js");
  expect((await providerHealth()).find(c => c.id === oauth.id)).toMatchObject({ state, lastErrorCategory: category, isActive: true, quota: { known: false } });
  await repo.updateProviderConnection(oauth.id, { isActive: false });
});
