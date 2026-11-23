import { addMute } from "@/lib/notifications/store";
import { adminRoute, json } from "@/lib/notifications/routes";

export const POST = adminRoute((db, body, now) => {
  addMute(db, body, now);
  return json({ ok: true }, 201);
});
export const DELETE = adminRoute((db, { id }) => json({ ok: !!db.run("DELETE FROM notificationMutes WHERE id=?", [id]).changes }));
