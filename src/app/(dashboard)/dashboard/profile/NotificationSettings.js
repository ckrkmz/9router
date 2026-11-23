"use client";

import { useEffect, useState } from "react";
import Card from "@/shared/components/Card";
import { translate } from "@/i18n/runtime";
import { EVENT_TYPES, eventLabels } from "@/shared/constants/notificationTypes";

const field = "grid gap-1 text-sm";
const input = "w-full rounded border border-border bg-surface px-2 py-1";
const button = "rounded border border-border px-3 py-1 text-sm hover:border-primary disabled:opacity-50";
const base = "/api/notifications/";
function Field({ title, ...props }) {
  return <label className={field}><span>{title}</span><input className={input} required {...props} /></label>;
}
async function loadSettings(signal) {
  const res = await fetch(base + "settings", { cache: "no-store", signal });
  if (!res.ok) throw Error();
  return res.json();
}
export default function NotificationSettings() {
  const [data, setData] = useState(null), [kind, setKind] = useState("webhook");
  const [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    loadSettings(controller.signal).then(setData).catch(() => {
      if (!controller.signal.aborted) setMessage("Could not load notifications");
    });
    return () => controller.abort();
  }, []);

  async function change(path, method, payload, reset) {
    setBusy(true);
    try {
      const res = await fetch(base + path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!res.ok) { setMessage(res.status === 429 ? "Channel rate limit reached" : "Notification action failed"); return; }
      reset?.();
      setMessage(path.endsWith("/test") ? "Test notification sent" : "Changes saved");
      setData(await loadSettings());
    } catch { setMessage("Notification action failed"); }
    finally { setBusy(false); }
  }
  function submit(path, method, numbers = [], reset = false) {
    return e => {
      e.preventDefault();
      const form = e.currentTarget, payload = Object.fromEntries(new FormData(form));
      for (const key of numbers) payload[key] = Number(payload[key]);
      if (payload.allowInsecureLocal) payload.allowInsecureLocal = true;
      change(path, method, payload, reset ? () => form.reset() : null);
    };
  }
  return <Card><div className="space-y-4 p-4">
    <h2 className="text-lg font-semibold">Notifications</h2>
    {message && <p role="status">{message}</p>}
    {data && <fieldset disabled={busy} className="space-y-5"><legend className="sr-only">Notifications</legend>
      <div><h3 id="notify-channels" className="font-semibold">Delivery channels</h3>
        <ul>{data.channels.map(c => <li key={c.id} className="my-2 flex flex-wrap items-center gap-2 text-sm">
          <strong>{c.kind}</strong><code>{c.id.slice(0, 8)}</code><span>{c.perMinute}/min</span>
          <button className={button} onClick={() => change("channels/test", "POST", { id: c.id })}>Send test notification</button>
          <button className={button} onClick={() => change("channels", "DELETE", { id: c.id })}>Delete channel</button>
        </li>)}</ul>
        <form method="post" action={base + "channels"} aria-labelledby="notify-channels" className="mt-2 grid gap-2 sm:grid-cols-2" onSubmit={submit("channels", "POST", ["perMinute"], true)}>
          <label className={field}>Channel<select name="kind" className={input} value={kind} onChange={e => setKind(e.target.value)}>
            <option value="webhook">Webhook</option><option value="telegram">Telegram</option></select></label>
          <Field title="Maximum sends per minute" type="number" name="perMinute" defaultValue="10" min="1" max="120" />
          {kind === "webhook" ? <>
            <Field title="Webhook URL" type="url" name="url" autoComplete="off" />
            <Field title="HMAC secret (optional)" type="password" name="secret" autoComplete="new-password" required={false} />
            <label><input type="checkbox" name="allowInsecureLocal" /> <span>Allow HTTP to public addresses</span></label>
          </> : <>
            <Field title="Bot token" type="password" name="token" autoComplete="new-password" />
            <Field title="Chat ID" name="chatId" autoComplete="off" />
          </>}
          <button className={button}>Add channel</button>
        </form>
      </div>
      <div><h3 id="notify-thresholds" className="font-semibold">Error thresholds (15 minutes)</h3>
        <form method="post" action={base + "settings"} aria-labelledby="notify-thresholds" className="grid gap-2 sm:grid-cols-3" onSubmit={submit("settings", "PATCH", ["minRequests", "errorPercent"])}>
          <Field title="Minimum requests" type="number" min="1" max="1000000" name="minRequests" defaultValue={data.thresholds.minRequests} />
          <Field title="Error rate (%)" type="number" min="1" max="100" name="errorPercent" defaultValue={data.thresholds.errorPercent} />
          <button className={button}>Save thresholds</button>
        </form>
      </div>
      <div><h3 id="notify-mutes" className="font-semibold">Temporary mutes</h3>
        <ul>{data.mutes.map(m => <li key={m.id} className="my-2 flex flex-wrap items-center gap-2 text-sm">
          <span>{translate(eventLabels[m.type] || "All events")}</span><code>{m.target}</code>
          <time>{new Date(m.untilAt).toLocaleString()}</time><button className={button} onClick={() => change("mutes", "DELETE", { id: m.id })}>Unmute</button>
        </li>)}</ul>
        <form method="post" action={base + "mutes"} aria-labelledby="notify-mutes" className="grid gap-2 sm:grid-cols-2" onSubmit={submit("mutes", "POST", ["minutes"], true)}>
          <label className={field}>Event type<select className={input} name="type"><option value="">All events</option>
            {EVENT_TYPES.map(t => <option key={t} value={t}>{translate(eventLabels[t])}</option>)}</select></label>
          <Field title="Target from notification (optional)" name="target" required={false} />
          <Field title="Mute duration (minutes)" type="number" name="minutes" defaultValue="60" min="1" max="525600" />
          <button className={button}>Add mute</button>
        </form>
      </div>
    </fieldset>}
  </div></Card>;
}
