"use client";

import { useEffect, useId, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getCurrentLocale, onLocaleChange, translate } from "@/i18n/runtime";
import { parseUsageRange } from "@/lib/usage/range.js";

const box = "rounded-xl border border-border bg-surface p-4";
const control = "rounded-lg border border-border bg-surface px-3 py-2 text-sm";
const periods = [["1h","1h"],["24h","24h"],["7d","7d"],["30d","30d"],["90d","90d"],["custom","Custom range"],["all","All time"]];
const dimensions = { provider:"Provider", model:"Model", apiKey:"API key", connection:"Connection" };
const metrics = { requests:"Requests", failed:"Failed", tokens:"Tokens", cost:"Estimated cost" };
const totals = { requests:"Requests", success:"Successful", failed:"Failed", inputTokens:"Input tokens",
  outputTokens:"Output tokens", cachedTokens:"Cached tokens", reasoningTokens:"Reasoning tokens",
  usageUnreported:"Usage not reported", estimatedCost:"Estimated cost" };
const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const fmt = (n,locale) => n == null ? "—" : n.toLocaleString(locale, { maximumFractionDigits:2 });
const money = (v,locale) => v.toLocaleString(locale, { style:"currency",currency:"USD",maximumFractionDigits:6 });

function RangeControls({ query, setQuery }) {
  const [period,setPeriod] = useState("7d");
  const [from,setFrom] = useState("");
  const [to,setTo] = useState("");
  const id = useId();
  let custom = "";
  if (from && to) {
    const params = new URLSearchParams({from:from+"Z",to:to+"Z"});
    try { parseUsageRange(params); custom=params.toString(); } catch { /* Show inline validation. */ }
  }
  function change(value) {
    setPeriod(value);
    setQuery(value === "custom" ? custom : "period="+value);
  }
  return <div className="flex flex-wrap items-end gap-3">
    <label htmlFor={id}><span className="block text-sm">Period</span>
      <select id={id} className={control} value={period} onChange={e => change(e.target.value)}>
        {periods.map(([value,label]) => <option value={value} key={value}>{label}</option>)}
      </select>
    </label>
    {period === "custom" && <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); if (custom) setQuery(custom); }}>
      {[[from,setFrom,"From (UTC)","from"],[to,setTo,"To (UTC, exclusive)","to"]].map(([value,set,label,key]) =>
        <label key={key} htmlFor={id+key}><span className="block text-sm">{label}</span>
          <input id={id+key} type="datetime-local" required className={control} value={value}
            onChange={e => { set(e.target.value); setQuery(""); }} /></label>)}
      <button type="submit" className={control} disabled={!custom || custom===query}>Apply</button>
      {from && to && !custom && <span role="alert">End must follow start, within two years.</span>}
    </form>}
  </div>;
}

function Breakdown({title,rows,locale}) {
  const id = useId();
  const [filter,setFilter] = useState("");
  const [sort,setSort] = useState({key:"requests",ascending:false});
  const cols = {name:title,requests:"Requests",tokens:"Tokens",cost:"Estimated cost",errorRate:"Error rate"};
  const label = row => row.name ?? (row.id || translate("Unknown"));
  const visible = rows.filter(r => [label(r),r.id,r.project].some(v => v?.toLocaleLowerCase(locale).includes(filter.toLocaleLowerCase(locale))))
    .sort((a,b) => (sort.key==="name" ? label(a).localeCompare(label(b),locale) : a[sort.key]-b[sort.key]) * (sort.ascending ? 1 : -1));
  return <section className={box+" min-w-0"}>
    <h3 id={id} className="font-semibold">{title}</h3>
    <label htmlFor={id+"search"} className="mt-2 block text-sm">Search</label>
    <input id={id+"search"} type="search" className={control+" mb-3 w-full"} value={filter} onChange={e => setFilter(e.target.value)} />
    <div className="overflow-x-auto" role="region" aria-labelledby={id} tabIndex={0}>
      <table className="w-full min-w-max text-left text-sm tabular-nums"><caption className="sr-only">{title}</caption>
        <thead><tr>{Object.entries(cols).map(([key,text]) => <th scope="col" key={key} className="pr-3"
          aria-sort={sort.key===key ? sort.ascending ? "ascending":"descending" : undefined}>
          <button type="button" className="py-2" onClick={() => setSort({ key,ascending:sort.key===key ? !sort.ascending : key==="name" })}>
            <span>{text}</span>{sort.key===key && <span aria-hidden="true">{sort.ascending ? " ↑":" ↓"}</span>}
          </button></th>)}</tr></thead>
        <tbody>{visible.map((r,i) => <tr key={r.id || i} className="border-t border-border">
          <th scope="row" className="py-2 pr-3 font-normal"><span data-i18n-skip>{label(r)}</span>
            {r.project && <small className="block" data-i18n-skip>{r.project}</small>}
            {r.id && <small className="block text-text-muted" data-i18n-skip>{r.id}</small>}</th>
          {[fmt(r.requests,locale),fmt(r.tokens,locale),money(r.cost,locale),fmt(r.errorRate*100,locale)+"%"].map((v,j) =>
            <td key={j} className="pr-3">{v}</td>)}</tr>)}</tbody>
      </table>{!visible.length && <p className="py-2 text-text-muted">No matching rows</p>}
    </div>
  </section>;
}

function Activity({data,locale}) {
  const [metric,setMetric] = useState("requests");
  const id = useId();
  const dateFormat = new Intl.DateTimeFormat(locale, {timeZone:"UTC",month:"short",day:"numeric",
    ...(data.range.bucketSeconds<86400 && {hour:"2-digit",minute:"2-digit",hourCycle:"h23"})});
  // A numeric UTC axis preserves gaps between occupied buckets.
  const series = data.timeSeries.map(row => ({ ...row, time: Date.parse(row.timestamp) })).filter(row => Number.isFinite(row.time));
  const counts = new Map(data.heatmap.map(r => [r.day*24+r.hour,r.requests]));
  const max = Math.max(1,...counts.values());
  return <>
    <section className={box}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="font-semibold">Activity over time (UTC)</h3>
        <select className={control} value={metric} aria-label={translate("Chart metric")} onChange={e => setMetric(e.target.value)}>
          {Object.entries(metrics).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select>
      </div>
      {series.length ? <ResponsiveContainer width="100%" height={220}>
        <BarChart data={series}>
          <CartesianGrid vertical={false} strokeOpacity={0.18} />
          <XAxis dataKey="time" type="number" scale="utc" domain={["dataMin","dataMax"]} tickFormatter={v => dateFormat.format(new Date(v))} minTickGap={24} />
          <YAxis width={60}/><Tooltip labelFormatter={v => dateFormat.format(new Date(v))}/>
          <Bar dataKey={metric} name={translate(metrics[metric])} fill="#0d9488" isAnimationActive={false}/>
        </BarChart></ResponsiveContainer> : <p>No data for this period</p>}
    </section>
    <section className={box}><h3 id={id} className="mb-3 font-semibold">Hourly activity (UTC)</h3>
      <div role="region" aria-labelledby={id} tabIndex={0} className="overflow-x-auto">
        <table className="w-full min-w-max border-separate text-center text-xs tabular-nums">
          <caption className="sr-only">Requests by weekday and hour</caption>
          <thead><tr><th scope="col">Day</th>{Array.from({length:24},(_,h) => <th key={h} scope="col">{String(h).padStart(2,"0")}</th>)}</tr></thead>
          <tbody>{days.map((day,d) => <tr key={day}><th className="pr-2 text-left" scope="row">{day}</th>
            {Array.from({length:24},(_,h) => { const n=counts.get(d*24+h) || 0;
              return <td key={h} className="min-w-6 rounded p-1" style={{backgroundColor:n ? `rgba(13,148,136,${0.1+0.5*n/max})` : undefined}}>{n}</td>;
            })}</tr>)}</tbody>
        </table>
      </div>
    </section>
  </>;
}

export default function Analytics() {
  const projectInput = useId();
  const [rangeQuery,setQuery] = useState("period=7d");
  const [project,setProject] = useState("");
  const query = rangeQuery && rangeQuery + (project ? "&" + new URLSearchParams({project}) : "");
  const [result,setResult] = useState(null);
  const [locale,setLocale] = useState(getCurrentLocale);
  useEffect(() => onLocaleChange(() => setLocale(getCurrentLocale())), []);
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    fetch("/api/usage/analytics?"+query,{signal:controller.signal,cache:"no-store"})
      .then(async res => { if (!res.ok) throw new Error(); return res.json(); })
      .then(data => { if (!controller.signal.aborted) setResult({query,data}); })
      .catch(() => { if (!controller.signal.aborted) setResult({query,error:true}); });
    return () => controller.abort();
  },[query]);
  const current = query && result?.query === query ? result : null;
  const data = current?.data;
  const download = data && new URLSearchParams(data.range.from ? {from:data.range.from,to:data.range.to} : {period:"all"});
  if (download && project) download.set("project", project);
  return <div className="flex min-w-0 flex-col gap-4">
    <div className={box+" flex flex-wrap items-end justify-between gap-4"}>
      <RangeControls query={rangeQuery} setQuery={setQuery}/>
      <search><form onSubmit={e => { e.preventDefault(); setProject(new FormData(e.currentTarget).get("project").trim()); }}
        className="flex items-end gap-2">
        <label htmlFor={projectInput}><span className="block text-sm">Project</span><input id={projectInput} name="project" maxLength={120}
          className={control} placeholder="All projects" type="search"/></label>
        <button className={control} type="submit">Apply</button>
      </form></search>
      {data && (data.totals.requests > 1000000 ? <p>Export limit: one million rows. Select a shorter range.</p> :
        <div className="flex gap-2">{["csv","json"].map(f => <a download key={f} className={control}
          href={`/api/usage/export?format=${f}&${download}`}>{f === "csv" ? "Download CSV" : "Download JSON"}</a>)}</div>)}
    </div>
    {query && !current && <p role="status">Loading analytics…</p>}
    {current?.error && <p role="alert">Could not load analytics.</p>}
    {data && <>
      <p className="text-sm text-text-muted">Costs are estimates at the recorded tariff, not invoices.</p>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {Object.entries(totals).map(([k,v]) => <div key={k} className={box}><dt className="text-sm text-text-muted">{v}</dt>
          <dd className="text-xl font-semibold tabular-nums">{k==="estimatedCost" ? money(data.totals[k],locale) : fmt(data.totals[k],locale)}</dd></div>)}
      </dl>
      <section className={box}><h3 className="font-semibold">Measured latency (ms)</h3>
        <dl className="mt-2 grid grid-cols-4 gap-2">{Object.entries(data.latencyMs).map(([k,v]) =>
          <div key={k}><dt>{k==="avg" ? "Average" : k}</dt><dd className="font-semibold">{fmt(v,locale)}</dd></div>)}</dl></section>
      <Activity data={data} locale={locale}/>
      <h3 className="font-semibold">Top 20 by requests</h3>
      <div className="grid gap-4 xl:grid-cols-2">{Object.entries(dimensions).map(([k,v]) =>
        <Breakdown key={k} title={v} rows={data.breakdowns[k]} locale={locale}/>)}</div>
      <section className={box}><h3 className="font-semibold">Connections with most errors</h3>
        {data.errorConnections.length ? <ol>{data.errorConnections.map((r,i) =>
          <li key={i} className="mt-2"><b>{r.name ?? translate("Unknown")}</b> · {fmt(r.failed,locale)}
            <small className="block">{Object.entries(r.categories).map(([k,v]) => k+": "+v).join(" · ")}</small></li>)}</ol> : <p>No data for this period</p>}</section>
      <section className={box}><h3 className="font-semibold">Recorded tariffs</h3>
        {data.tariffs.length ? <ul>{data.tariffs.map((r,i) => <li key={i}><span>{r.source==="user" ? "User rate" : "Default rate"}</span>
          {" · "}{r.updatedAt || r.version}</li>)}</ul> : <p>No tariff recorded</p>}</section>
    </>}
  </div>;
}
