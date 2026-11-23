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

it.each(["claude", "codex"])("%s binds saved credentials to the endpoint and keeps them out of panel status", async tool => {
  const { POST, GET, DELETE } = await loaders[`../../src/app/api/cli-tools/${tool}-settings/route.js`]();
  const claude = tool === "claude";
  const file = path.join(home, claude ? ".claude/settings.json" : ".codex/config.toml");
  const sidecar = path.join(home, claude ? ".claude.json" : ".codex/auth.json");
  await fs.mkdir(path.dirname(file), { recursive: true });
  const independent = JSON.stringify({ other: "independent-account" });
  await fs.writeFile(sidecar, independent);
  const apply = (url, key) => POST({ json: async () => claude
    ? { env: { ANTHROPIC_BASE_URL: url, ANTHROPIC_AUTH_TOKEN: key, ANTHROPIC_DEFAULT_SONNET_MODEL: "fixture" } }
    : { baseUrl: url, apiKey: key, model: "fixture" } });
  const a = "https://one.invalid/v1", b = "https://two.invalid/v1";
  expect((await apply(a, "")).status).toBe(400);
  expect((await apply(a, "first-test-token")).status).toBe(200);
  expect((await apply(a, "")).status).toBe(200);
  const before = await fs.readFile(file, "utf8");
  const sideBefore = await fs.readFile(sidecar, "utf8");
  expect(before).toContain("first-test-token");
  const status = await (await GET()).json();
  expect(JSON.stringify(status)).toContain("fixture");
  expect(JSON.stringify(status)).not.toContain("first-test-token");
  expect((await apply(b, "")).status).toBe(400);
  expect(await fs.readFile(file, "utf8")).toBe(before);
  expect(await fs.readFile(sidecar, "utf8")).toBe(sideBefore);
  expect((await apply(b, "second-test-token")).status).toBe(200);
  const after = await fs.readFile(file, "utf8");
  expect(after).toContain("second-test-token");
  expect(after).not.toContain("first-test-token");
  expect((await DELETE()).status).toBe(200);
  expect(JSON.parse(await fs.readFile(sidecar, "utf8"))).toEqual(JSON.parse(independent));
});
