import { POST } from "@/app/api/api-keys/route";
import type { AuthSession } from "@/lib/types";

const api = vi.hoisted(() => ({ accountSession: vi.fn(), getEntitlementServer: vi.fn(), createApiKeyServer: vi.fn() }));
vi.mock("@/lib/accountServer", async (original) => ({ ...await original(), ...api }));

const session: AuthSession = {
  token: "server-only-bearer", refresh_token: "server-only-refresh",
  user: { id: "1", name: "Ada", email: "ada@example.com", tenant_id: "tenant-1" },
  tenant: { id: "tenant-1", name: "Acme", role: "owner" },
  expires_at: "2030-01-20T13:00:00Z", session_expires_at: "2030-01-21T12:00:00Z",
};
const request = (kind: string, origin = "https://ui.milog.test") => new Request("https://ui.milog.test/api/api-keys", {
  method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify({ name: "Production", kind, password: "step-up" }),
});

describe("paid key BFF boundary", () => {
  beforeEach(() => {
    vi.stubEnv("MILOG_UI_ORIGIN", "https://ui.milog.test");
    api.accountSession.mockResolvedValue(session);
    api.getEntitlementServer.mockResolvedValue({ state: "evaluation", can_create_paid_key: false });
    api.createApiKeyServer.mockResolvedValue({ data: { id: "key-1" }, api_key: "one-time-key" });
  });
  afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });

  it("rejects paid issuance before the API confirms eligibility", async () => {
    const response = await POST(request("paid"));
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "entitlement_required" });
    expect(api.createApiKeyServer).not.toHaveBeenCalled();
  });

  it("permits a paid key using fresh authoritative entitlement and preserves no-store", async () => {
    api.getEntitlementServer.mockResolvedValue({ state: "paid", can_create_paid_key: true });
    const response = await POST(request("paid"));
    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(api.createApiKeyServer).toHaveBeenCalledWith({ name: "Production", kind: "paid", password: "step-up" }, session);
  });

  it("preserves temporary issuance and rejects legacy kinds", async () => {
    expect((await POST(request("temporary"))).status).toBe(201);
    expect(api.getEntitlementServer).not.toHaveBeenCalled();
    expect((await POST(request("legacy"))).status).toBe(422);
    expect(api.createApiKeyServer).toHaveBeenCalledOnce();
  });

  it("blocks members and cross-origin requests before paid entitlement or creation", async () => {
    api.accountSession.mockResolvedValue({ ...session, tenant: { ...session.tenant, role: "member" } });
    expect((await POST(request("paid"))).status).toBe(403);
    expect((await POST(request("paid", "https://untrusted.test"))).status).toBe(403);
    expect(api.getEntitlementServer).not.toHaveBeenCalled();
    expect(api.createApiKeyServer).not.toHaveBeenCalled();
  });
});
