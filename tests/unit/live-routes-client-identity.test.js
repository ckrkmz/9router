import { describe, expect, it } from "vitest";
import { detectClientDetails, platformFrom } from "../../open-sse/utils/clientDetector.js";
import { clientKeyOf, summarizeLiveRoutes } from "../../src/shared/utils/liveRoutes.js";

describe("platformFrom", () => {
  it("reads the OS label from a Codex User-Agent", () => {
    expect(platformFrom("codex_cli_rs/0.171.0 (Windows 10.0.26100; x86_64) WindowsTerminal")).toBe("Windows 10.0.26100 x86_64");
    expect(platformFrom("codex_cli_rs/0.171.0 (Mac OS 15.3.1; arm64) iTerm.app/3.5")).toBe("Mac OS 15.3.1 arm64");
  });

  it("strips anything that is not a plain label and caps the length", () => {
    expect(platformFrom("x/1 (<script>alert(1)</script>; a)")).toBe(null); // nested parens: no clean group
    expect(platformFrom("x/1 (Linux \"quoted\" <b>; x86_64)")).toBe("Linux quoted b x86_64");
    expect(platformFrom(`x/1 (${"A".repeat(200)})`)).toBeNull(); // group longer than 120 chars is ignored
    expect(platformFrom(`x/1 (${"Linux ".repeat(20)})`).length).toBeLessThanOrEqual(40);
  });

  it("returns null without a parenthesised group", () => {
    expect(platformFrom("curl/8.5.0")).toBeNull();
    expect(platformFrom("")).toBeNull();
  });

  it("is reported with the client details", () => {
    expect(detectClientDetails({ "user-agent": "codex_cli_rs/0.171.0 (Windows 10.0.26100; x86_64)" }))
      .toEqual({ name: "Codex", version: "0.171.0", platform: "Windows 10.0.26100 x86_64" });
  });
});

describe("client identity", () => {
  const base = {
    status: "ok", startedAt: 1000, endedAt: 2000, model: "gpt-6.2-sol", connectionId: "c1",
    ip: "192.168.30.163", client: { name: "Codex", version: "0.171.0", platform: "Windows 10.0.26100 x86_64" },
  };

  it("keeps people behind one address apart by API key", () => {
    const a = { ...base, id: "1", keyId: "k-fatih", keyName: "Fatih", sessionId: "s1" };
    const b = { ...base, id: "2", keyId: "k-ilker", keyName: "Ilker", sessionId: "s2" };
    expect(clientKeyOf(a)).not.toBe(clientKeyOf(b));
    const summary = summarizeLiveRoutes([a, b], { window: 60000, now: 2500 });
    expect(summary.clients).toHaveLength(2);
    expect(summary.clients.map((c) => c.keyName).sort()).toEqual(["Fatih", "Ilker"]);
  });

  it("keeps one key's sessions on one client", () => {
    const a = { ...base, id: "1", keyId: "k-fatih", sessionId: "s1" };
    const b = { ...base, id: "2", keyId: "k-fatih", sessionId: "s2" };
    const summary = summarizeLiveRoutes([a, b], { window: 60000, now: 2500 });
    expect(summary.clients).toHaveLength(1);
    expect(summary.clients[0].sessions).toBe(2);
  });
});
