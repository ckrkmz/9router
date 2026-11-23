import { afterEach, beforeEach, expect, it, vi } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { resolveCliApiKey } from "../../src/app/api/cli-tools/resolveApiKey.js";

const loaders = import.meta.glob("../../src/app/api/cli-tools/*-settings/route.js");
let home;
beforeEach(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), "cli-panel-key-"));
  vi.spyOn(os, "homedir").mockReturnValue(home);
  for (const env of ["HOME", "USERPROFILE", "APPDATA", "XDG_CONFIG_HOME"]) vi.stubEnv(env, home);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await fs.rm(home, { recursive: true, force: true });
});

it.each(["crush", "codewhale", "forge", "smelt", "copilot", "opencode", "pi", "omp", "deepseek-tui", "grok-build"])(
  "%s: explicit key, same-endpoint reuse, unchanged file after refused switch, explicit replacement", async tool => {
    const { POST } = await loaders[`../../src/app/api/cli-tools/${tool}-settings/route.js`]();
    const apply = (baseUrl, apiKey) => POST({ json: async () => ({ baseUrl, apiKey, model: "fixture", models: ["fixture"] }) });
    const original = "https://one.invalid/v1", other = "https://two.invalid/v1";
    expect((await apply(original, "")).status).toBe(400);
    const initial = await apply(original, "fixture-first-key");
    expect(initial.status).toBe(200);
    const file = (await initial.json()).configPath;
    expect(file.startsWith(home + path.sep)).toBe(true);
    expect((await apply(original, "")).status).toBe(200);
    const before = await fs.readFile(file, "utf8");
    expect(before).toContain("fixture-first-key");
    expect((await apply(other, "")).status).toBe(400);
    expect(await fs.readFile(file, "utf8")).toBe(before);
    expect((await apply(other, "fixture-second-key")).status).toBe(200);
    const after = await fs.readFile(file, "utf8");
    expect(after).toContain("fixture-second-key");
    expect(after).not.toContain("fixture-first-key");
  }
);

it("rejects a masked selection rather than silently substituting the stored key", () => {
  expect(() => resolveCliApiKey("abc…xyz", "a", "a", "fixture")).toThrow();
  expect(resolveCliApiKey("sk_9router", "a", "a", "fixture")).toBe("fixture");
});
