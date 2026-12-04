import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const scripts = fileURLToPath(new URL("../../scripts/enterprise/", import.meta.url));

describe.skipIf(process.platform !== "linux")("enterprise data files", () => {
  it("publishes updater status without writing through status or request links", () => {
    const output = execFileSync("bash", [join(scripts, "test-update.sh")], { encoding: "utf8" });
    expect(output).toContain("ok   status and request symlinks are replaced or removed");
  });

  it("rejects service environment links while preserving a regular file", () => {
    const output = execFileSync("bash", [join(scripts, "test-harden.sh")], { encoding: "utf8" });
    expect(output).toContain("ok   symlink EnvironmentFile refused");
  });

  it("changes and restores permissions on files inside DATA_DIR without following links", () => {
    const root = mkdtempSync(join(tmpdir(), "harden-test-"));
    try {
      const data = join(root, "data");
      const snapshot = join(root, "snapshot");
      const owned = join(data, "owned");
      const sibling = join(root, "sibling");
      mkdirSync(data);
      writeFileSync(owned, "inside");
      writeFileSync(sibling, "outside");
      chmodSync(owned, 0o640);
      chmodSync(sibling, 0o640);
      symlinkSync(sibling, join(data, "link"));
      const run = (action, ...args) => execFileSync("python3", ["-I", join(scripts, "harden-data.py"), action, data, ...args]);
      writeFileSync(snapshot, run("snapshot"));
      run("apply", String(process.getuid()), String(process.getgid()));
      expect(statSync(owned).mode & 0o777).toBe(0o600);
      expect(statSync(sibling).mode & 0o777).toBe(0o640);
      if (process.getuid() === 0) {
        run("restore", snapshot);
        expect(statSync(owned).mode & 0o777).toBe(0o640);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("backs up a regular database and refuses to read catalog links", () => {
    const root = mkdtempSync(join(tmpdir(), "backup-test-"));
    try {
      const data = join(root, "data");
      const unit = join(root, "test.service");
      const pkg = join(root, "package.json");
      mkdirSync(join(data, "db"), { recursive: true });
      writeFileSync(unit, "[Service]\n");
      writeFileSync(pkg, '{"version":"1.0.0"}');
      execFileSync("python3", ["-I", "-c",
        "import sqlite3,sys; sqlite3.connect(sys.argv[1]).execute('CREATE TABLE apiKeys (id INTEGER)')",
        join(data, "db", "data.sqlite")]);
      const args = ["-I", join(scripts, "backup.py"), "--no-secrets", "--data", data, "--unit", unit, "--package", pkg, "--parent", root];
      const normal = spawnSync("python3", args, { encoding: "utf8" });
      expect(normal.stderr).toBe("");
      expect(normal.status).toBe(0);
      expect(JSON.parse(readFileSync(join(data, "backup-status.json"), "utf8"))).toEqual({ status: "ok" });

      symlinkSync(unit, join(data, "model-catalog.json"));
      const linked = spawnSync("python3", args, { encoding: "utf8" });
      expect(linked.status).toBe(1);
      expect(JSON.parse(readFileSync(join(data, "backup-status.json"), "utf8"))).toEqual({ status: "failed" });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
