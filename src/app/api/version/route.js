import { isCommunityScriptsInstall } from "@/lib/managedInstall";
import { compareVersions as compareSemver, fetchLatestReleaseVersion, isEnterpriseBuild, isUpdaterInstalled } from "@/lib/enterpriseUpdate";
import https from "https";
import pkg from "../../../../package.json" with { type: "json" };

const NPM_PACKAGE_NAME = "9router";
const VERSION_CACHE_TTL_MS = 3600000; // cache npm latest lookup for 1h

// Survive hot reload; one cache per process
const versionCache = (global.__npmVersionCache ??= { value: null, fetchedAt: 0 });

// Fetch latest version from npm registry
function fetchLatestVersion() {
  return new Promise((resolve) => {
    const req = https.get(
      `https://registry.npmjs.org/${NPM_PACKAGE_NAME}/latest`,
      { timeout: 4000 },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(data).version || null);
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.on("error", () => resolve(null));
    req.on("timeout", () => { req.destroy(); resolve(null); });
  });
}

function compareVersions(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

async function getLatestVersionCached(enterprise) {
  if (versionCache.value && Date.now() - versionCache.fetchedAt < VERSION_CACHE_TTL_MS) {
    return versionCache.value;
  }
  const latest = enterprise ? await fetchLatestReleaseVersion() : await fetchLatestVersion();
  if (latest) {
    versionCache.value = latest;
    versionCache.fetchedAt = Date.now();
  }
  return latest;
}

export async function GET() {
  const currentVersion = pkg.version;
  // Enterprise builds come from this fork's GitHub releases; the upstream npm
  // package cannot open their database, so never offer it to them.
  if (isEnterpriseBuild(currentVersion)) {
    const latestVersion = await getLatestVersionCached(true);
    const hasUpdate = latestVersion ? compareSemver(latestVersion, currentVersion) > 0 : false;
    return Response.json({
      currentVersion,
      latestVersion,
      hasUpdate,
      managedUpdate: false,
      updateMode: isUpdaterInstalled() ? "release" : "release-manual",
    });
  }

  const latestVersion = await getLatestVersionCached(false);
  const hasUpdate = latestVersion ? compareVersions(latestVersion, currentVersion) > 0 : false;

  return Response.json({ currentVersion, latestVersion, hasUpdate, managedUpdate: isCommunityScriptsInstall() });
}
