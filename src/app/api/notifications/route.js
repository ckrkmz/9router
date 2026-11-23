import { dashboardRole } from "@/dashboardGuard";
import { getAdapter } from "@/lib/db/driver";
import { inbox, inRange } from "@/lib/notifications/store";
import { adminRoute, json } from "@/lib/notifications/routes";

export async function GET(request) {
  if (!await dashboardRole(request)) return json({ error: "Unauthorized" }, 401);
  const cursor = new URL(request.url).searchParams.get("before");
  if (cursor !== null && !inRange(Number(cursor), 1, Number.MAX_SAFE_INTEGER)) return json({ error: "Invalid cursor" }, 400);
  return json(inbox(await getAdapter(), cursor === null ? null : Number(cursor)));
}

export const PATCH = adminRoute((db, { id }, now) => {
  if (!inRange(id, 1, Number.MAX_SAFE_INTEGER)) return json({ error: "Invalid notification ID" }, 400);
  db.run("UPDATE notifications SET readAt=coalesce(readAt,?) WHERE id=?", [now, id]);
  return json({ ok: true });
});
