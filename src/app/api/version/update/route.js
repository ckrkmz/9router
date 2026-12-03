import { managedUpdateConflict } from "@/lib/managedInstall";
import { NextResponse } from "next/server";
import { killAppProcesses, spawnUpdaterAndExit } from "@/lib/appUpdater";
import { isEnterpriseBuild, isUpdaterInstalled, requestUpdate } from "@/lib/enterpriseUpdate";
import pkg from "../../../../../package.json" with { type: "json" };

export async function POST() {
  // Enterprise: hand off to the root-owned systemd updater, which picks the latest
  // GitHub release itself. Nothing from this request reaches it.
  if (isEnterpriseBuild(pkg.version)) {
    if (!isUpdaterInstalled()) {
      return NextResponse.json(
        { success: false, code: "updater_missing", message: "Updater is not installed on this host. Run scripts/enterprise/install-updater.sh as root." },
        { status: 409 }
      );
    }
    try {
      requestUpdate();
    } catch {
      return NextResponse.json({ success: false, message: "Could not queue the update" }, { status: 500 });
    }
    return NextResponse.json({ success: true, mode: "release", message: "Update queued. The service restarts when it is installed." }, { status: 202 });
  }

  const conflict = managedUpdateConflict();
  if (conflict) return conflict;
  if (process.env.NODE_ENV !== "production") {
    return NextResponse.json(
      { success: false, message: "Update is only available in production build (9router CLI)" },
      { status: 403 }
    );
  }

  try {
    // Kill sibling processes (cloudflared, MITM, stray next-server) to release file locks on Windows
    await killAppProcesses();
  } catch { /* best effort */ }

  // Schedule detached updater then exit current server process
  spawnUpdaterAndExit();

  return NextResponse.json({ success: true, message: "Updater started. This app will exit shortly." });
}
