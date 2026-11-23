import { settings, saveThresholds } from "@/lib/notifications/store";
import { adminRoute, json } from "@/lib/notifications/routes";

export const GET = adminRoute((db, _, now) => json(settings(db, now)));
export const PATCH = adminRoute((db, body) => {
  saveThresholds(db, body);
  return json({ ok: true });
});
