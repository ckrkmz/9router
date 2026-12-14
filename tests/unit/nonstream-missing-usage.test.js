// A non-streaming upstream that omits `usage` must still be counted: the
// streaming path estimates tokens from the content, so the JSON path does too,
// marked as an estimate (usageReported:false), instead of dropping the request
// from usage statistics altogether.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/usageDb.js", () => ({
  appendRequestLog: vi.fn(async () => {}),
  saveRequestDetail: vi.fn(async () => {}),
  saveRequestUsage: vi.fn(async () => {}),
}));

import { handleNonStreamingResponse } from "../../open-sse/handlers/chatCore/nonStreamingHandler.js";
import { FORMATS } from "../../open-sse/translator/formats.js";
import { saveRequestUsage } from "@/lib/usageDb.js";

beforeEach(() => vi.clearAllMocks());

function context(json, targetFormat) {
  return {
    providerResponse: new Response(JSON.stringify(json), { headers: { "content-type": "application/json" } }),
    provider: "test", model: "test-model", sourceFormat: FORMATS.OPENAI, targetFormat,
    body: { model: "test-model", stream: false, messages: [{ role: "user", content: "say hello please" }] }, stream: false,
    requestStartTime: Date.now(), connectionId: "test-connection",
    clientRawRequest: { endpoint: "/v1/chat/completions" },
    onRequestSuccess: vi.fn(), trackDone: vi.fn(), appendLog: vi.fn(),
    reqLogger: { logProviderResponse: vi.fn(), logConvertedResponse: vi.fn() },
    log: { line: vi.fn() },
  };
}

const text = "Hello there, this is a reasonably long answer.";
const bodies = [
  ["openai", FORMATS.OPENAI, { id: "x", choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }] }],
  ["claude", FORMATS.CLAUDE, { id: "x", type: "message", content: [{ type: "text", text }], stop_reason: "end_turn" }],
  ["gemini", FORMATS.GEMINI, { candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] }],
];

describe("non-streaming response without usage", () => {
  it.each(bodies)("%s: records an estimate", async (_label, targetFormat, json) => {
    const result = await handleNonStreamingResponse(context(json, targetFormat));
    expect(result.success).toBe(true);
    expect(saveRequestUsage).toHaveBeenCalledOnce();
    const saved = saveRequestUsage.mock.calls[0][0];
    expect(saved.usageReported).toBe(false);
    expect(saved.tokens.completion_tokens).toBeGreaterThan(0);
    expect(saved.tokens.prompt_tokens).toBeGreaterThan(0);
  });

  it("keeps a reported zero as a measurement", async () => {
    const json = { ...bodies[0][2], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } };
    await handleNonStreamingResponse(context(json, FORMATS.OPENAI));
    expect(saveRequestUsage).toHaveBeenCalledOnce();
    const saved = saveRequestUsage.mock.calls[0][0];
    expect(saved.usageReported).toBe(true);
    expect(saved.tokens.completion_tokens).toBe(0);
  });

  it("does not invent usage for an empty answer", async () => {
    const json = { id: "x", choices: [{ index: 0, message: { role: "assistant", content: "" }, finish_reason: "stop" }] };
    await handleNonStreamingResponse(context(json, FORMATS.OPENAI));
    expect(saveRequestUsage).not.toHaveBeenCalled();
  });
});
