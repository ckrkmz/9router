import ConsoleLogClient from "./ConsoleLogClient";
import { headers, cookies } from "next/headers";
import { redirect } from "next/navigation";
import { dashboardRole } from "@/dashboardGuard";

// Force dynamic so Next.js standalone build includes the server-side JS file
export const dynamic = "force-dynamic";

export default async function ConsoleLogPage() {
  const role = await dashboardRole({ headers: await headers(), cookies: await cookies() });
  if (role !== "admin") redirect("/dashboard/endpoint");
  return <ConsoleLogClient />;
}
