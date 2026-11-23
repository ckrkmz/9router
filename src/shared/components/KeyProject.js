import { useId } from "react";

export function ProjectFilter({ keys, value, onChange }) {
  const id = useId();
  const projects = [...new Set(keys.map(k => k.project).filter(Boolean))].sort();
  return <label htmlFor={id} className="mb-3 flex items-center gap-2 text-sm">
    <span>Project</span>
    <select id={id} className="rounded border border-border bg-surface px-2 py-1" value={value} onChange={e => onChange(e.target.value)}>
      <option value="">All projects</option>
      {projects.map(p => <option key={p} value={p} data-i18n-skip>{p}</option>)}
    </select>
  </label>;
}

export function ProjectBadge({ project }) {
  return project ? <span data-i18n-skip className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{project}</span> : null;
}
