import { getDashboardAuthSession } from "@/lib/auth/dashboardSession";
import { hasValidCliToken } from "@/dashboardGuard";
import { rotateApiKey } from "@/lib/db/repos/apiKeysRepo.js";

const errors = {
  400: "Expected a positive integer keyVersion",
  401: "Unauthorized",
  403: "Administrator required",
  404: "Key not found",
  409: "Key version changed",
  500: "Failed to rotate key",
  503: "Rotation requires native SQLite",
};
const reply = (status, body = { error: errors[status] }) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request, { params }) {
  try {
    const session = await getDashboardAuthSession(request.cookies.get("auth_token")?.value);
    if (session) {
      if (session.authenticated !== true ||
          (session.role !== undefined && !["admin", "Admin"].includes(session.role))) return reply(403);
    } else if (!(await hasValidCliToken(request))) return reply(401);
    const body = await request.json().catch(() => null);
    if (!Number.isSafeInteger(body?.keyVersion) || body.keyVersion < 1) return reply(400);
    const { id } = await params;
    const { status, ...result } = await rotateApiKey(id, body.keyVersion);
    return status === 200 ? reply(status, result) : reply(status);
  } catch {
    return reply(500);
  }
}
