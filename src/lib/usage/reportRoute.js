import { requireDashboardAdmin } from "@/dashboardGuard";
import { getAdapter } from "../db/driver.js";
import { parseUsageRange, UsageInputError } from "./range.js";

export function reportRoute(render) {
  return async request => {
    const denied = await requireDashboardAdmin(request);
    if (denied) return denied;
    try {
      const params = new URL(request.url).searchParams;
      const range = parseUsageRange(params);
      return render(await getAdapter(), range, params);
    } catch (error) {
      const invalid = error instanceof UsageInputError;
      if (!invalid) console.error("[usage] Report query failed", error.name);
      return Response.json({ error: invalid ? error.message : "Could not generate usage report" },
        { status: invalid ? error.status : 500, headers: { "Cache-Control": "no-store" } });
    }
  };
}
