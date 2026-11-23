"use client";

import { useEffect, useId, useState } from "react";
import { REQUEST_WINDOWS } from "@/shared/utils/requestWindows";

const labels = { minute: "Per minute", hour: "Per hour", day: "Per day", month: "Per month" };

function QuotaEditor({ keyId, heading }) {
  const [windows, setWindows] = useState(null);
  const [revision, refresh] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const path = "/api/keys/" + encodeURIComponent(keyId);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch(path + "/request-quotas", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setWindows(data.windows);
      } catch {
        if (!controller.signal.aborted) setMessage("Could not load quotas. Reopen to retry.");
      }
    })();
    return () => controller.abort();
  }, [path, revision]);

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const changes = {};
    for (const { name, limit } of REQUEST_WINDOWS) {
      const raw = fields.get(limit);
      const value = raw === "" ? null : Number(raw);
      if (value !== windows[name].limit) changes[limit] = value;
    }
    setBusy(true);
    setMessage("");
    try {
      if (Object.keys(changes).length) {
        const response = await fetch(path, { method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(changes) });
        if (!response.ok) throw new Error();
      }
      setWindows(null);
      refresh(n => n + 1);
      setMessage("Request quotas saved.");
    } catch {
      setMessage("Could not save quotas. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-2 rounded-lg border border-border p-3 text-sm">
    {windows ? <form aria-labelledby={heading} method="post" onSubmit={save}>
      <p id={heading + "-hint"} className="mb-2 text-text-muted">Leave a limit blank for unlimited requests. Periods reset in UTC.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {REQUEST_WINDOWS.map(({ name, limit }) => <div key={name}>
          <label htmlFor={heading + name} className="block font-medium">{labels[name]}</label>
          <input type="number" inputMode="numeric" id={heading + name} name={limit}
            min="1" max={Number.MAX_SAFE_INTEGER} step="1" defaultValue={windows[name].limit ?? ""}
            aria-describedby={heading + "-hint " + heading + name + "-remaining"} disabled={busy}
            className="my-1 min-h-12 w-full rounded border border-border bg-transparent px-2 text-base" />
          <div id={heading + name + "-remaining"} className="text-xs text-text-muted">
            <span>Remaining</span>: <span>{windows[name].remaining ?? "Unlimited"}</span>
          </div>
        </div>)}
      </div>
      <button className="mt-2 min-h-12 text-primary font-medium" type="submit" disabled={busy}>Save request quotas</button>
    </form> : !message && <p>Loading quotas...</p>}
    <p role="status" className="text-text-muted">{message}</p>
  </div>;
}

export default function KeyRequestQuotas({ keyId }) {
  const heading = useId();
  const [open, setOpen] = useState(false);
  return <details className="mt-2" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary id={heading} className="cursor-pointer text-sm font-medium text-primary">Request quotas</summary>
    {open && <QuotaEditor keyId={keyId} heading={heading} />}
  </details>;
}
