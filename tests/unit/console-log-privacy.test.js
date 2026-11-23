import { expect, it, vi } from "vitest";

it("redacts console arguments and substituted credentials before terminal and dashboard output", async () => {
  const { initConsoleLogCapture, getConsoleLogs } = await import("@/lib/consoleLogBuffer");
  const methods = ["log","info","warn","error","debug"];
  const originals = Object.fromEntries(methods.map(k => [k, console[k]]));
  const terminal = vi.fn();
  try {
    console.warn = terminal;
    initConsoleLogCapture();
    console.warn("HTTP Bearer %s", "opaque-fixture");
    console.warn("request", { nested: [{ password: "private-fixture" }] });
    console.warn(new Error("unable to authenticate with sk-token-fixture"));
    for (const text of [JSON.stringify(terminal.mock.calls), JSON.stringify(getConsoleLogs())]) {
      expect(text).toContain("[REDACTED]");
      expect(text).not.toMatch(/opaque-fixture|private-fixture|sk-token-fixture/);
    }
  } finally {
    Object.assign(console, originals);
    delete global._consoleLogBufferState;
  }
});
