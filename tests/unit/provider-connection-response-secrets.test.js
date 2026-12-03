import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, PUT } from "@/app/api/providers/[id]/route.js";
import { toProviderConnectionResponse } from "@/lib/providerConnectionResponse.js";

const { getProviderConnectionById, updateProviderConnection } = vi.hoisted(() => ({
  getProviderConnectionById: vi.fn(),
  updateProviderConnection: vi.fn(),
}));
vi.mock("@/models", () => ({ getProviderConnectionById, updateProviderConnection }));
vi.mock("@/lib/observability/providerAudit", () => ({ withProviderAudit: (handler) => handler }));

const connection = {
  id: "example",
  provider: "kiro",
  accessToken: "top-level-access",
  apiKey: "top-level-key",
  authType: "oauth",
  providerSpecificData: {
    clientId: "example-client",
    clientSecret: "saved-client-secret",
    sessionToken: "saved-session-token",
    secretAccessKey: "saved-aws-secret",
    authMethod: "idc",
    region: "us-east-1",
    profileArn: "example-profile",
    nested: {
      refreshToken: "saved-refresh",
      servicePrivate_key: "private-key",
      tokenExpiresAt: 1234,
      tokenType: "bearer",
    },
    entries: [{ email: "user@example.test", cookies: ["saved-cookie"], apiKey: "saved-key" }],
  },
};

describe("provider connection response secrets", () => {
  beforeEach(() => {
    getProviderConnectionById.mockReset().mockResolvedValue(connection);
    updateProviderConnection.mockReset().mockImplementation(async (_, patch) => ({ ...connection, ...patch }));
  });

  it("redacts credentials from non-AWS connections, preserving metadata including expiry and type", () => {
    expect(toProviderConnectionResponse(connection)).toEqual({
      id: "example",
      provider: "kiro",
      authType: "oauth",
      providerSpecificData: {
        clientId: "example-client",
        authMethod: "idc",
        region: "us-east-1",
        profileArn: "example-profile",
        nested: { tokenExpiresAt: 1234, tokenType: "bearer" },
        entries: [{ email: "user@example.test" }],
      },
    });
  });

  it("preserves redacted secrets when a client reads, edits and saves metadata", async () => {
    const url = "https://router.example.test/api/providers/example";
    const context = { params: Promise.resolve({ id: connection.id }) };
    const detail = await (await GET(new Request(url), context)).json();
    const metadata = detail.connection.providerSpecificData;
    metadata.region = "eu-central-1";
    metadata.nested.tokenExpiresAt = 5678;
    const response = await PUT(new Request(url, {
      method: "PUT",
      body: JSON.stringify({ providerSpecificData: metadata }),
    }), context);
    expect(response.status).toBe(200);
    expect((await response.json()).connection.providerSpecificData).toEqual(metadata);
    expect(updateProviderConnection).toHaveBeenCalledExactlyOnceWith(connection.id, {
      providerSpecificData: {
        ...connection.providerSpecificData,
        region: "eu-central-1",
        nested: { ...connection.providerSpecificData.nested, tokenExpiresAt: 5678 },
      },
    });
  });
});
