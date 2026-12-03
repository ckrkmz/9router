import fs from "node:fs";
import path from "path";
import os from "os";

const APP_NAME = "9router";

function defaultDir() {
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), APP_NAME);
  }
  return path.join(os.homedir(), `.${APP_NAME}`);
}

export function getDataDir() {
  const configured = process.env.DATA_DIR;
  if (!configured) return defaultDir();

  // On Windows, ignore Unix-style absolute paths (e.g. /var/lib/...) that come
  // from a Linux-targeted .env or Docker config — they are not valid here.
  if (process.platform === "win32" && /^\//.test(configured)) {
    console.warn(`[DATA_DIR] '${configured}' is a Unix path on Windows → fallback to default`);
    return defaultDir();
  }

  try {
    fs.mkdirSync(configured, { recursive: true, mode: 0o700 });
    return configured;
  } catch (e) {
    if (e?.code === "EACCES" || e?.code === "EPERM") {
      console.warn(`[DATA_DIR] '${configured}' not writable → fallback ~/.${APP_NAME}`);
      return defaultDir();
    }
    throw e;
  }
}

export const DATA_DIR = getDataDir();

export function restrictPermissions(target, mode) {
  // Windows uses ACLs; POSIX permission bits do not describe access there.
  if (process.platform === "win32") return;
  try {
    const stat = fs.statSync(target);
    if (!(stat.mode & 0o077)) return;
    if (stat.uid !== process.getuid()) {
      console.warn(`[DATA_DIR] '${target}' is accessible to other users and is owned by another user; set mode ${mode.toString(8)}.`);
      return;
    }
    fs.chmodSync(target, mode);
  } catch (error) {
    console.warn(`[DATA_DIR] Could not restrict permissions on '${target}': ${error.code || error.message}`);
  }
}
