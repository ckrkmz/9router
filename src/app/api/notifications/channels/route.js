import { addChannel } from "@/lib/notifications/store";
import { adminRoute, json } from "@/lib/notifications/routes";

export const POST = adminRoute(async (db, body) => json({ id: await addChannel(db, body) }, 201), "notification.channel.add");
export const DELETE = adminRoute((db, { id }) =>
  db.run("DELETE FROM notificationChannels WHERE id=?", [id]).changes ? json({ ok: true }) : json({ ok: false }, 404),
"notification.channel.delete");
