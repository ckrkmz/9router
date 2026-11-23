import { requireDashboardAdmin } from "@/dashboardGuard";
import { audit } from "@/lib/observability/audit";
import { getAdapter } from "@/lib/db/driver";
import { endCaptureWindow } from "@/lib/db/logRetention";

async function change(request, enable) {
  const denied = await requireDashboardAdmin(request, { requireCredential: true });
  if (denied) return denied;
  let until = null;
  if (enable) {
    const body = await request.json().catch(() => null);
    if (!Number.isInteger(body?.minutes) || body.minutes < 1 || body.minutes > 1440)
      return Response.json({ error: "minutes must be an integer from 1 to 1440" }, { status: 400 });
    until = new Date(Date.now() + body.minutes * 60_000).toISOString();
  }
  const db = await getAdapter();
  db.transaction(() => {
    endCaptureWindow(db);
    db.run(`INSERT INTO settings(id,data) VALUES(1,json_object('debugBodyLoggingUntil',?))
      ON CONFLICT(id) DO UPDATE SET data=json_set(settings.data,'$.debugBodyLoggingUntil',?)`, [until, until]);
  });
  await audit(request, enable ? "debug.enable" : "debug.disable");
  return Response.json({ debugBodyLoggingUntil: until }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = request => change(request, true);
export const DELETE = request => change(request, false);
