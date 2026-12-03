import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { compareVersions, isEnterpriseBuild, readUpdateStatus, requestUpdate } from "@/lib/enterpriseUpdate";

describe("enterprise update", () => {
  it("orders enterprise prereleases numerically", () => {
    expect(compareVersions("0.5.123-enterprise.10", "0.5.123-enterprise.9")).toBe(1);
    expect(compareVersions("0.5.123-enterprise.9", "0.5.123-enterprise.10")).toBe(-1);
    expect(compareVersions("0.5.124-enterprise.1", "0.5.123-enterprise.20")).toBe(1);
    expect(compareVersions("0.5.123", "0.5.123-enterprise.20")).toBe(1);
    expect(compareVersions("0.5.123-enterprise.20", "0.5.123-enterprise.20")).toBe(0);
  });

  it("detects enterprise builds", () => {
    expect(isEnterpriseBuild("0.5.123-enterprise.20")).toBe(true);
    expect(isEnterpriseBuild("0.5.123")).toBe(false);
  });

  it("writes a request and reads only well-formed status", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "9r-update-"));
    requestUpdate(dir);
    expect(fs.existsSync(path.join(dir, "update-request"))).toBe(true);
    expect(readUpdateStatus(dir)).toBeNull();
    fs.writeFileSync(path.join(dir, "update-status.json"), JSON.stringify({ state: "pwned", version: "1.0.0" }));
    expect(readUpdateStatus(dir)).toBeNull();
    fs.writeFileSync(path.join(dir, "update-status.json"),
      JSON.stringify({ state: "installing", version: "0.5.123-enterprise.21", message: "Installing", at: "2026-12-03T10:00:00Z" }));
    expect(readUpdateStatus(dir)).toMatchObject({ state: "installing", version: "0.5.123-enterprise.21" });
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
