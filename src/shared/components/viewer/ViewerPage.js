"use client";

import { useEffect, useState } from "react";
import Card from "../Card";
import { ProjectFilter, ProjectBadge } from "../KeyProject";

const totals = { totalRequests: "Requests", totalPromptTokens: "Input tokens", totalCompletionTokens: "Output tokens",
  totalCachedTokens: "Cached tokens", totalCost: "Estimated cost" };

export default function ViewerPage({ page }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [project, setProject] = useState("");
  useEffect(() => {
    if (!page) return;
    const controller = new AbortController();
    fetch(page.api, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const value = await response.json();
        if (!controller.signal.aborted) setData(value);
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [page]);
  if (!page) return <Card><h2 className="font-semibold">Administrator access required</h2></Card>;
  if (failed) return <Card><p role="alert">Could not load summary</p></Card>;
  if (!data) return <Card><p role="status">Loading...</p></Card>;
  return <Card>
    <h2 className="mb-3 text-lg font-semibold">{page.title}</h2>
    {data.keys && <>
      <ProjectFilter keys={data.keys} value={project} onChange={setProject}/>
      {!data.keys.length && <p>No API keys yet</p>}
      <ul className="divide-y divide-border">{data.keys.filter(k => !project || k.project === project).map(k =>
        <li key={k.id} className="flex flex-wrap items-center gap-3 py-2">
          <strong data-i18n-skip>{k.name}</strong><ProjectBadge project={k.project}/>
          <span data-i18n-skip>{k.owner}</span><span>{k.isActive ? "Active" : "Paused"}</span>
        </li>)}</ul>
    </>}
    {data.providers && <ul>{data.providers.map(p => <li key={p.provider} className="py-2">
      <strong data-i18n-skip>{p.provider}</strong> · {p.active}/{p.total} <span>Active</span></li>)}</ul>}
    {data.combos && <ul>{data.combos.map(c => <li key={c.id} className="py-2" data-i18n-skip>
      <strong>{c.name}</strong> · {c.models.join(", ")}</li>)}</ul>}
    {data.totalRequests != null && <><p>Last 7 days</p><dl>{Object.entries(totals).map(([key, label]) =>
      <div key={key} className="flex justify-between py-2"><dt>{label}</dt><dd>{data[key]}</dd></div>)}</dl></>}
  </Card>;
}
