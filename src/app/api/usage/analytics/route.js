import { usageAnalytics } from "@/lib/usage/analytics.js";
import { reportRoute } from "@/lib/usage/reportRoute.js";

export const GET = reportRoute((db, range) =>
  Response.json(usageAnalytics(db, range), { headers: { "Cache-Control": "no-store" } }));
