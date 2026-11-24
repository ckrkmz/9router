import { Children } from "react";

export default function KeySection({ title, description, icon, action, children }) {
  return (
    <section className="min-w-0 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 grow basis-64 items-start gap-3">
          <span
            aria-hidden="true"
            className="material-symbols-outlined grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-[20px] text-primary"
          >
            {icon}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-text-main">{title}</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-text-muted">{description}</p>
          </div>
        </div>
        {action}
      </div>
      {Children.toArray(children).length > 0 && <div className="mt-4">{children}</div>}
    </section>
  );
}
