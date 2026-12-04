import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleImageGeneration } from "../../src/sse/handlers/imageGeneration.js";
import { handleSearch } from "../../src/sse/handlers/search.js";
import { handleEmbeddings } from "../../src/sse/handlers/embeddings.js";
import { handleTts } from "../../src/sse/handlers/tts.js";
import { handleStt } from "../../src/sse/handlers/stt.js";
import { handleVideoCreate, handleVideoGet } from "../../src/sse/handlers/videoGeneration.js";
import { startInference } from "@/lib/observability/requestContext.js";

const { getCredentials, markUnavailable, observe } = vi.hoisted(() => ({
  getCredentials: vi.fn(), markUnavailable: vi.fn(), observe: vi.fn(),
}));

vi.mock("../../src/sse/services/auth.js", () => ({
  getProviderCredentials: getCredentials, markAccountUnavailable: markUnavailable,
  clearAccountError: vi.fn(), extractApiKey: () => "client-key", isValidApiKey: async () => true,
}));
vi.mock("@/lib/localDb", () => ({
  getSettings: async () => ({ requireApiKey: true }), getCombos: async () => [], getCustomModels: async () => [],
}));
vi.mock("../../src/sse/services/model.js", () => ({
  getModelInfo: async (name) => {
    const [provider, model] = name.split(/\/(.*)/s);
    return { provider, model };
  },
  getComboModels: async () => null,
}));
vi.mock("../../src/sse/services/keyAccess.js", () => ({
  getKeyAccessContext: async () => null,
  enforceKeyAccess: async () => null,
  enforceKeyAccessProvider: async () => null,
  enforceKeyAccessResolved: async () => null,
  enforceChatOnlyAccessProgram: () => null,
}));
vi.mock("../../src/sse/services/tokenRefresh.js", () => ({
  updateProviderCredentials: vi.fn(), checkAndRefreshToken: async (_provider, creds) => creds,
}));
vi.mock("@/lib/observability/providerHealth.js", () => ({ observeConnection: observe }));

function request(body) {
  return new Request("https://router.example.test/v1", {
    method: "POST",
    ...(body instanceof FormData
      ? { body }
      : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  });
}

describe("request errors do not change shared media account state", () => {
  let fetchMock;

  beforeEach(() => {
    vi.resetAllMocks();
    getCredentials
      .mockResolvedValueOnce({ connectionId: "first", accessToken: "token", apiKey: "stored-key" })
      .mockResolvedValueOnce({ connectionId: "second", accessToken: "token", apiKey: "stored-key" })
      .mockResolvedValue(null);
    markUnavailable.mockResolvedValue({ shouldFallback: true });
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  function expectNoLock(attempts = 1) {
    expect(getCredentials).toHaveBeenCalledTimes(attempts);
    expect(markUnavailable).not.toHaveBeenCalled();
    expect(observe).not.toHaveBeenCalled();
  }

  it("rejects a registered Codex chat model before making an image call", async () => {
    const req = request({ model: "codex/gpt-6-sol", prompt: "draw a cat" });
    const response = await startInference(req, () => handleImageGeneration(req));
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("does not support image generation");
    expect(fetchMock).not.toHaveBeenCalled();
    expectNoLock(0);
  });

  it.each([
    ['event: response.output_text.delta\ndata: {"delta":"rate limit"}\n\n', "Codex returned text instead of an image"],
    ['event: response.completed\ndata: {"response":{"output":[]}}\n\n', "Codex completed without an image"],
  ])("returns a Codex response without an image as a client error", async (stream, message) => {
    fetchMock.mockResolvedValueOnce(new Response(stream, { headers: { "Content-Type": "text/event-stream" } }));
    const req = request({ model: "codex/gpt-6-sol-image", prompt: "draw a cat" });
    const response = await startInference(req, () => handleImageGeneration(req));
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(message);
    expect(fetchMock).toHaveBeenCalledOnce();
    expectNoLock();
  });

  it("still records and rotates on upstream rate limiting", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ error: "Too many requests" }, { status: 429 }))
      .mockResolvedValueOnce(Response.json({ data: [{ b64_json: "aW1hZ2U=" }] }));
    const response = await handleImageGeneration(request({ model: "codex/gpt-image-2", prompt: "draw a cat" }));
    expect(response.status).toBe(200);
    expect(markUnavailable).toHaveBeenCalledExactlyOnceWith("first", 429, expect.any(String), "codex", "gpt-image-2");
    expect(getCredentials).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["search", handleSearch, { provider: "xquik", query: "test", provider_options: { queryType: "unsupported" } }, "queryType"],
    ["embeddings", handleEmbeddings, { model: "openai/test", input: { text: "bad input" } }, "input must be"],
    ["TTS", handleTts, { model: "gemini/Kore", input: " " }, "Missing required field: input"],
    ["video", (req) => handleVideoCreate(req, "edits"), { model: "openrouter/test", prompt: "test" }, "supports 'generations' only"],
  ])("returns local %s validation without trying another account", async (_kind, handler, body, message) => {
    const req = request(body);
    const response = await startInference(req, () => handler(req));
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(message);
    expect(fetchMock).not.toHaveBeenCalled();
    expectNoLock();
  });

  it("does not mark a Gemini TTS account when a successful response contains no audio", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ candidates: [{ finishReason: "SAFETY" }] }));
    const req = request({ model: "gemini/Kore", input: "test" });
    const response = await startInference(req, () => handleTts(req));
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("Gemini TTS returned no audio");
    expect(fetchMock).toHaveBeenCalledOnce();
    expectNoLock();
  });

  it("does not mark any account for an invalid Vertex polling ID", async () => {
    getCredentials.mockReset().mockResolvedValueOnce({
      connectionId: "first", accessToken: "token", providerSpecificData: { projectId: "test" },
    });
    const req = new Request("https://router.example.test/v1/video?provider=vertex");
    const response = await startInference(req, () => handleVideoGet(req, "invalid"));
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("Invalid Vertex video job id");
    expect(fetchMock).not.toHaveBeenCalled();
    expectNoLock();
  });

  it("does not mark any account for an invalid STT file field", async () => {
    const form = new FormData();
    form.set("model", "openai/whisper-1");
    form.set("file", "text field");
    const req = request(form);
    const response = await startInference(req, () => handleStt(req));
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("file must be an audio upload");
    expect(fetchMock).not.toHaveBeenCalled();
    expectNoLock();
  });
});
