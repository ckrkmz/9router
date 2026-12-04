import { describe, expect, it } from "vitest";

import { CodexExecutor } from "../../open-sse/executors/codex.js";
import { translateRequest } from "../../open-sse/translator/index.js";

const credentials = { connectionId: "fixture", accessToken: "fixture-token" };

function transform(accessPrograms) {
  return new CodexExecutor().transformRequest("gpt-6-sol", {
    model: "gpt-6-sol", input: "hello", access_programs: accessPrograms,
  }, true, credentials);
}

describe("Codex Daybreak access program passthrough", () => {
  it("forwards the Daybreak Blue cyber program", () => {
    expect(transform({ cyber: "daybreak_blue" }).access_programs).toEqual({ cyber: "daybreak_blue" });
  });

  it("keeps only the cyber key", () => {
    expect(transform({ cyber: "daybreak_blue", other: "x" }).access_programs).toEqual({ cyber: "daybreak_blue" });
  });

  it.each([
    ["Daybreak Red", { cyber: "daybreak_red" }],
    ["unknown program", { cyber: "anything" }],
    ["non-string value", { cyber: ["daybreak_blue"] }],
    ["array", ["daybreak_blue"]],
    ["string", "daybreak_blue"],
    ["null", null],
  ])("strips %s", (_label, value) => {
    expect(transform(value)).not.toHaveProperty("access_programs");
  });

  it("is absent when the client does not send it", () => {
    const body = new CodexExecutor().transformRequest("gpt-6-sol", { model: "gpt-6-sol", input: "hello" }, true, credentials);
    expect(body).not.toHaveProperty("access_programs");
  });

  it("survives Responses → Codex request translation", () => {
    const translated = translateRequest("openai-responses", "openai-responses", "gpt-6-sol", {
      model: "gpt-6-sol", input: "hello", access_programs: { cyber: "daybreak_blue" },
    }, true, credentials, "codex");
    const body = new CodexExecutor().transformRequest("gpt-6-sol", translated, true, credentials);
    expect(body.access_programs).toEqual({ cyber: "daybreak_blue" });
  });
});
