import { getAdapter } from "@/lib/db/driver.js";

// Aggregate in SQLite; never load connection credentials or free-text errors.
export async function GET() {
  const db = await getAdapter();
  const providers = db.all(`SELECT provider, COUNT(*) AS total,
    SUM(CASE WHEN isActive = 1 THEN 1 ELSE 0 END) AS active
    FROM providerConnections GROUP BY provider ORDER BY provider`);
  return Response.json({ providers }, { headers: { "Cache-Control": "no-store" } });
}
