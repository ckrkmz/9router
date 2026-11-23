"use client";

import { useEffect, useState } from "react";
import { translate } from "@/i18n/runtime";

import { eventLabels } from "@/shared/constants/notificationTypes";

const url = "/api/notifications";
export default function NotificationBell({ admin }) {
  const [open, setOpen] = useState(false), [cursor, setCursor] = useState(null);
  const [page, setPage] = useState({ notifications: [], unread: 0 }), [error, setError] = useState(false);
  const [version, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const res = await fetch(url + (cursor ? "?before=" + cursor : ""), { signal: controller.signal, cache: "no-store" });
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!controller.signal.aborted) { setPage(data); setError(false); }
      } catch { if (!controller.signal.aborted) setError(true); }
    };
    load();
    const timer = setInterval(load, 60_000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [cursor, version, open]);
  async function mark(id) {
    if (!admin) return;
    try {
      const res = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      if (!res.ok) throw Error();
      refresh(v => v + 1);
    } catch { setError(true); }
  }
  return <div className="relative">
    <button type="button" aria-expanded={open} aria-label={translate("Notifications") + " (" + page.unread + ")"}
      className="flex items-center gap-1 px-2 h-8 rounded-lg hover:bg-surface"
      onClick={() => { setCursor(null); setOpen(!open); }}>
      <span aria-hidden="true" className="material-symbols-outlined">notifications</span>
      {page.unread > 0 && <span className="text-xs font-semibold text-primary">{page.unread}</span>}
    </button>
    {open && <section aria-label={translate("Notifications")} onKeyDown={e => { if (e.key === "Escape") {
      e.currentTarget.previousElementSibling?.focus(); setOpen(false);
    } }} className="fixed right-2 sm:absolute sm:right-0 mt-2 w-96 max-w-[95vw] max-h-[70vh] overflow-y-auto rounded-lg border border-border bg-surface p-3 shadow-xl">
      <h2 className="font-semibold">Notifications</h2>
      {error && <p role="alert">Could not load notifications</p>}
      {!error && !page.notifications.length && <p>No notifications</p>}
      <ul>{page.notifications.map(n => <li key={n.id} className="border-b border-border py-2 text-sm">
        <strong>{translate(eventLabels[n.type])}</strong> · <span>{translate(n.state === "open" ? "Open incident" : "Resolved")}</span>
        <div className="break-words text-text-muted">{n.label} {n.target}</div>
        <time dateTime={new Date(n.lastAt).toISOString()}>{new Date(n.lastAt).toLocaleString()}</time>
        {admin && !n.readAt && <button className="ml-2 text-primary" onClick={() => mark(n.id)}>Mark as read</button>}
      </li>)}</ul>
      {cursor && <button className="mr-3 text-primary" onClick={() => setCursor(null)}>Latest</button>}
      {page.notifications.length === 100 && <button className="text-primary" onClick={() => setCursor(page.notifications.at(-1).id)}>Older notifications</button>}
    </section>}
  </div>;
}
