import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  upstream: vi.fn(),
  getProviderCredentials: vi.fn(),
  markAccountUnavailable: vi.fn(() => ({ shouldFallback: false })),
  observeConnection: vi.fn(),
  keys: new Map(),
}));

vi.mock("open-sse/utils/proxyFetch.js", async (importOriginal) => ({
  ...await importOriginal(),
  proxyAwareFetch: mocks.upstream,
}));
vi.mock("@/lib/localDb", () => ({
  getSettings: async () => ({ requireApiKey: false }),
  getModelAliases: async () => ({}),
  getComboByName: async () => null,
  getProviderNodes: async () => [],
}));
vi.mock("@/lib/db/repos/apiKeysRepo.js", async (importOriginal) => ({
  ...await importOriginal(),
  getApiKeyByKey: async (key) => mocks.keys.get(key) ?? null,
}));
vi.mock("@/lib/usageDb.js", () => ({
  trackPendingRequest: vi.fn(),
  appendRequestLog: vi.fn(async () => {}),
  saveRequestDetail: vi.fn(async () => {}),
}));
vi.mock("@/lib/db/repos/usageRepo.js", async (importOriginal) => ({
  ...await importOriginal(),
  saveRequestUsage: vi.fn(async () => {}),
}));
vi.mock("@/lib/observability/providerHealth.js", () => ({
  observeConnection: mocks.observeConnection,
}));
vi.mock("@/sse/services/auth.js", async (importOriginal) => ({
  ...await importOriginal(),
  getProviderCredentials: mocks.getProviderCredentials,
  markAccountUnavailable: mocks.markAccountUnavailable,
}));
vi.mock("@/sse/services/tokenRefresh.js", async (importOriginal) => ({
  ...await importOriginal(),
  checkAndRefreshToken: async (_provider, credentials) => credentials,
  updateProviderCredentials: vi.fn(async () => {}),
}));

import { CodexExecutor } from "open-sse/executors/codex.js";
import { POST as chat } from "@/app/api/v1/chat/completions/route.js";
import { POST as responses } from "@/app/api/v1/responses/route.js";
import { POST as compact } from "@/app/api/v1/responses/compact/route.js";
import { POST as messages } from "@/app/api/v1/messages/route.js";

const chatInput = { messages: [{ role: "user", content: "hello" }] };
const responsesInput = { input: "hello" };
const sources = [
  ["/v1/chat/completions", chat, chatInput],
  ["/v1/responses", responses, responsesInput],
  ["/v1/responses/compact", compact, responsesInput],
  ["/v1/messages", messages, { ...chatInput, max_tokens: 64 }],
];
const blueFlag = { cyber: "daybreak_blue" };
let blueKey, ordinaryKey;

beforeEach(() => {
  vi.clearAllMocks();
  blueKey = randomUUID();
  ordinaryKey = randomUUID();
  mocks.keys.clear();
  mocks.keys.set(blueKey, { id: "blue", accessProgram: "daybreak_blue", isActive: true });
  mocks.keys.set(ordinaryKey, { id: "ordinary", accessProgram: null, isActive: true });
  mocks.getProviderCredentials.mockImplementation(async () => ({
    connectionId: "fixture", connectionName: "fixture", accessToken: randomUUID(),
  }));
  mocks.markAccountUnavailable.mockResolvedValue({ shouldFallback: false });
  mocks.upstream.mockImplementation(async () => Response.json({ error: { message: "fixture stop" } }, { status: 400 }));
});
afterEach(() => vi.restoreAllMocks());

function request(path, body, key, model = "cx/gpt-6-sol") {
  return new Request(`data:${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(key && { Authorization: `Bearer ${key}` }) },
    body: JSON.stringify({ model, ...body }),
  });
}

const sent = () => JSON.parse(mocks.upstream.mock.calls.at(-1)[1].body);

describe("Daybreak Blue wire policy", () => {
  it.each(sources)("injects only the policy flag for %s", async (path, route, input) => {
    await route(request(path, input, blueKey));
    expect(sent()).toMatchObject({ access_programs: blueFlag, input: expect.anything() });
    await route(request(path, { ...input, access_programs: { cyber: "daybreak_red", other: true } }, blueKey));
    expect(sent().access_programs).toEqual(blueFlag);
  });

  it.each(sources)("strips a client flag from ordinary and anonymous requests for %s", async (path, route, input) => {
    for (const key of [ordinaryKey, null]) {
      await route(request(path, { ...input, access_programs: blueFlag }, key));
      expect(sent()).not.toHaveProperty("access_programs");
    }
  });

  it("strips the flag for other providers even with same format forwarding", async () => {
    await chat(request(sources[0][0], { ...chatInput, access_programs: blueFlag }, ordinaryKey, "openai/gpt-4o"));
    expect(sent()).toMatchObject(chatInput);
    expect(sent()).not.toHaveProperty("access_programs");
  });

  it("strips a raw body flag and rejects an unsupported internal program", () => {
    const body = new CodexExecutor().transformRequest("gpt-6-sol", {
      input: "hello", access_programs: blueFlag,
    }, true, {}, { accessProgram: "daybreak_red" });
    expect(body).not.toHaveProperty("access_programs");
  });
});

describe("Daybreak Blue upstream rejection", () => {
  it.each([
    { detail: "Daybreak isn't available for this model. Turn off Daybreak or choose another model." },
    { error: { code: "unsupported_access_program" } },
    { code: "access_program_not_enabled" },
  ])("returns 400 without refreshing, cooling down or trying another account (%j)", async (rejection) => {
    const refresh = vi.spyOn(CodexExecutor.prototype, "refreshCredentials").mockResolvedValue(null);
    mocks.upstream.mockResolvedValueOnce(Response.json(rejection, { status: 403 }));
    const response = await responses(request(sources[1][0], responsesInput, blueKey));
    expect(response.status).toBe(400);
    expect((await response.json()).error.message).toContain("Daybreak Blue is unavailable");
    expect(refresh).not.toHaveBeenCalled();
    expect(mocks.markAccountUnavailable).not.toHaveBeenCalled();
    expect(mocks.observeConnection).not.toHaveBeenCalled();
    expect(mocks.getProviderCredentials).toHaveBeenCalledTimes(1);
    expect(mocks.upstream).toHaveBeenCalledTimes(1);
  });

  it("keeps the policy on an auth retry and still stops on a Daybreak rejection", async () => {
    const refresh = vi.spyOn(CodexExecutor.prototype, "refreshCredentials")
      .mockResolvedValue({ accessToken: randomUUID() });
    mocks.upstream
      .mockResolvedValueOnce(Response.json({ error: "Forbidden" }, { status: 403 }))
      .mockResolvedValueOnce(Response.json({ error: { code: "unsupported_access_program" } }, { status: 403 }));
    const response = await chat(request(sources[0][0], chatInput, blueKey));
    expect(response.status).toBe(400);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(mocks.upstream.mock.calls.map(([, options]) => JSON.parse(options.body).access_programs))
      .toEqual([blueFlag, blueFlag]);
    expect(mocks.getProviderCredentials).toHaveBeenCalledTimes(1);
    expect(mocks.markAccountUnavailable).not.toHaveBeenCalled();
  });
});
