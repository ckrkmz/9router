// Server-side reader for model prices.
//
//   1. DATA_DIR/model-pricing.json — written by the daily models.dev sync
//   2. pricingSnapshot.json        — vendor list prices bundled at build time, so a
//                                    server that cannot reach models.dev still
//                                    prices OpenAI / Anthropic / Google … correctly
//
// Same caching rule as catalogOverride.js: one stat per lookup, re-parse only
// when the file's mtime changes.

import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/dataDir.js";
import { lookupCatalogPricing } from "./catalogPricing.js";
import snapshot from "./pricingSnapshot.json" with { type: "json" };

export const PRICING_FILE = path.join(DATA_DIR, "model-pricing.json");
export const PRICING_VERSION = 1;

let cache = null;
let cachedMtime = -1;

function loadLive() {
  let mtime;
  try {
    mtime = fs.statSync(PRICING_FILE).mtimeMs;
  } catch {
    cache = null;
    cachedMtime = -1;
    return null;
  }
  if (mtime === cachedMtime) return cache;
  cachedMtime = mtime;
  try {
    const parsed = JSON.parse(fs.readFileSync(PRICING_FILE, "utf8"));
    cache = parsed?.v === PRICING_VERSION && parsed.providers ? parsed : null;
  } catch {
    cache = null;
  }
  return cache;
}

export function invalidatePricingCatalog() {
  cachedMtime = -1;
}

/**
 * Price for one provider + model from the live catalog, else the bundled snapshot.
 * @returns {{ rates, provider, model, kind, source: "models.dev"|"snapshot", syncedAt }|null}
 */
export function getCatalogPricing(provider, model) {
  const live = loadLive();
  if (live) {
    const hit = lookupCatalogPricing(live, provider, model);
    if (hit) return { ...hit, source: "models.dev", syncedAt: live.syncedAt || null };
  }
  const hit = lookupCatalogPricing(snapshot, provider, model);
  return hit ? { ...hit, source: "snapshot", syncedAt: snapshot.syncedAt || null } : null;
}

export function getPricingCatalogInfo() {
  const live = loadLive();
  return {
    live: live ? { syncedAt: live.syncedAt || null, providers: Object.keys(live.providers).length } : null,
    snapshot: { syncedAt: snapshot.syncedAt || null, providers: Object.keys(snapshot.providers || {}).length },
  };
}
