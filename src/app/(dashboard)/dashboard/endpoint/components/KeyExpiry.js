"use client";

import { useEffect, useId, useState } from "react";
import { expiryInput, expiryInstant } from "@/shared/utils/keyExpiryTime";

function Editor({ keyId, saved, zone, onSaved }) {
  const id = useId();
  const [local, setLocal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    expiryInput(saved, zone).then(value => { if (active) setLocal(value); })
      .catch(() => { if (active) setMessage("Could not load expiry. Reopen to retry."); });
    return () => { active = false; };
  }, [saved, zone]);

  async function persist(remove) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      let value = null;
      if (!remove) {
        try { value = await expiryInstant(local, zone, saved); }
        catch {
          setMessage("Invalid or ambiguous local time. Choose another time.");
          return;
        }
      }
      const res = await fetch("/api/keys/" + encodeURIComponent(keyId), {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expiresAt: value }),
      });
      if (!res.ok) throw new Error();
      const { key } = await res.json();
      onSaved(key.expiresAt);
      setMessage(remove ? "Expiry removed." : "Expiry saved.");
    } catch {
      setMessage("Could not save expiry. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="mt-2 rounded-lg border border-border p-3 text-sm" method="post"
    onSubmit={event => { event.preventDefault(); persist(false); }}>
    <label htmlFor={id} className="block font-medium">Local expiry time</label>
    <p id={id + "-zone"} className="text-xs text-text-muted">{zone}</p>
    <input id={id} aria-describedby={id + "-zone"} name="expiresAt" type="datetime-local" step="any" required
      value={local ?? ""} disabled={busy || local === null} onChange={e => { setLocal(e.target.value); setMessage(""); }}
      className="my-1 min-h-12 w-full rounded border border-border bg-transparent px-2 text-base" />
    <div className="flex flex-wrap gap-4">
      <button type="submit" disabled={busy || local === null} className="min-h-12 font-medium text-primary">Save expiry</button>
      {saved && <button type="button" disabled={busy} onClick={() => persist(true)} className="min-h-12">Remove expiry</button>}
    </div>
    <p role="status" className="text-text-muted">{message}</p>
  </form>;
}

export default function KeyExpiry({ keyId, expiresAt, onSaved }) {
  const [open, setOpen] = useState(false);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return <details className="mt-2" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer text-sm font-medium text-primary">
      <span>Key expiry</span>: {expiresAt
        ? <time dateTime={expiresAt} title={expiresAt}>{new Date(expiresAt).toLocaleString(undefined, { timeZoneName: "short" })}</time>
        : <span>No expiry</span>}
    </summary>
    {open && <Editor keyId={keyId} saved={expiresAt} zone={zone} onSaved={onSaved} />}
  </details>;
}
