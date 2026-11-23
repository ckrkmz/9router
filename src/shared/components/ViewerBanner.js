export default function ViewerBanner({ role }) {
  if (role !== "viewer") return null;
  return (
    <div role="status" className="bg-amber-500/10 px-6 py-2 text-sm font-medium text-amber-800 dark:text-amber-300">
      Read-only access
    </div>
  );
}
