import Link from "next/link";
import { viewerPages, viewerPage } from "./routes";

export default function ViewerNav({ pathname, onClose }) {
  return <aside className="min-h-full w-72 border-r border-border bg-sidebar px-6 py-5">
    <Link href="/dashboard" onClick={onClose} className="text-lg font-semibold">9Router</Link>
    <nav className="mt-6 flex flex-col gap-1">
      {Object.entries(viewerPages).map(([href, page]) =>
        <Link key={href} href={href} onClick={onClose} aria-current={viewerPage(pathname) === page ? "page" : undefined}
          className="rounded-lg px-3 py-2 hover:bg-surface aria-[current=page]:bg-surface">{page.title}</Link>)}
    </nav>
  </aside>;
}
