"use client";

import { useState } from "react";
import { ACCOUNT_STRATEGIES, MIN_WEIGHT, MAX_WEIGHT } from "@/shared/constants/accountRouting";

const inputClass = "rounded-md border border-border bg-background px-2 py-1 text-xs";
const buttonClass = "rounded-md border border-border px-2 py-1 text-xs font-medium disabled:opacity-50";

function useSave() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  return { saving, error, submit: async (event, persist) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(false);
    try { await persist(); } catch { setError(true); } finally { setSaving(false); }
  } };
}

export function StrategyForm({ providerId, initial, sticky, onSaved }) {
  const [strategy, setStrategy] = useState(initial || "");
  const { submit, saving, error } = useSave();
  return <form className="flex flex-wrap items-center gap-2 text-xs" onSubmit={event => {
    const limit = Number(new FormData(event.currentTarget).get("sticky"));
    submit(event, async () => {
      const saved = await fetch("/api/settings", { method:"PATCH", headers:{"content-type":"application/json"},
        body:JSON.stringify({providerRouting: {provider:providerId, strategy, stickyLimit:limit}}) });
      if (!saved.ok) throw new Error();
      onSaved(strategy, limit);
    });
  }}>
    <label>Account selection <select className={inputClass} value={strategy} disabled={saving}
      onChange={e => setStrategy(e.target.value)}>
      <option value="">Use global strategy</option>
      {Object.entries(ACCOUNT_STRATEGIES).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
    </select></label>
    {strategy === "round-robin" && <label>Requests per account <input className={inputClass+" w-16"} name="sticky"
      type="number" min={1} step={1} required defaultValue={sticky || 1} disabled={saving} /></label>}
    <button type="submit" className={buttonClass} disabled={saving}>Save</button>
    {error && <span role="alert">Could not save routing settings.</span>}
  </form>;
}

export function WeightForm({ connection, onSaved }) {
  const { submit, saving, error } = useSave();
  return <form className="flex flex-wrap items-center gap-2 px-2 pb-2 text-xs" onSubmit={event => {
    const weight = Number(new FormData(event.currentTarget).get("weight"));
    submit(event, async () => {
      const res = await fetch(`/api/providers/${connection.id}`, {method:"PUT", headers:{"content-type":"application/json"},
        body:JSON.stringify({weight})});
      if (!res.ok) throw new Error();
      onSaved(weight);
    });
  }}>
    <label>Connection weight <input name="weight" className={inputClass+" w-16"} type="number" required
      min={MIN_WEIGHT} max={MAX_WEIGHT} step={1} defaultValue={connection.weight ?? MIN_WEIGHT} disabled={saving} /></label>
    <button type="submit" className={buttonClass} disabled={saving}>Save</button>
    {error && <span role="alert">Could not save routing settings.</span>}
  </form>;
}
