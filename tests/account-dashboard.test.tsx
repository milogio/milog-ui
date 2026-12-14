import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountDashboard } from "@/components/AccountDashboard";

const api = vi.hoisted(() => ({
  getEntitlement: vi.fn(), listApiKeys: vi.fn(), createApiKey: vi.fn(), revokeApiKey: vi.fn(),
}));
const auth = vi.hoisted(() => ({ role: "owner" as "owner" | "admin" | "member", tenantId: "tenant-1" }));
vi.mock("@/lib/accountApi", async (original) => ({ ...await original(), ...api }));
vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => ({
    user: { id: "1", name: "Ada", email: "ada@example.com", tenant_id: "tenant-1" },
    tenant: { id: auth.tenantId, name: auth.tenantId === "tenant-1" ? "Acme" : "Other company", role: auth.role },
    loading: false,
  }),
}));
vi.mock("@/components/ProtectedRoute", () => ({ ProtectedRoute: ({ children }: { children: React.ReactNode }) => children }));

const entitlement = {
  state: "evaluation", trial_ends_at: "2026-10-21T12:00:00Z", billing_status: "none",
  paid_through_at: null, grace_ends_at: null, can_create_temporary_key: true, can_create_paid_key: false,
};
const paidEntitlement = {
  ...entitlement, state: "paid", billing_status: "active", paid_through_at: "2026-11-21T12:00:00Z",
  can_create_temporary_key: false, can_create_paid_key: true,
};
const key = {
  id: "4b85ed15-f973-4ca9-bb7c-f2d825ef20d7", name: "Production", key_prefix: "milog_abc",
  kind: "temporary", status: "active", created_at: "2026-10-08T12:00:00Z",
  expires_at: "2026-10-15T12:00:00Z", revoked_at: null, last_used_at: null,
};

describe("account credentials", () => {
  beforeEach(() => {
    auth.role = "owner";
    auth.tenantId = "tenant-1";
    api.getEntitlement.mockResolvedValue(entitlement);
    api.listApiKeys.mockResolvedValue([key]);
  });
  afterEach(() => { vi.clearAllMocks(); vi.restoreAllMocks(); });

  it("shows entitlement to members without key controls or key-list calls", async () => {
    auth.role = "member";
    api.getEntitlement.mockResolvedValue(paidEntitlement);
    render(<AccountDashboard />);
    expect(await screen.findByText("paid", { exact: true })).toBeInTheDocument();
    expect(screen.getByText(/Only an owner or admin/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create permanent API key" })).not.toBeInTheDocument();
    expect(api.listApiKeys).not.toHaveBeenCalled();
  });

  it("shows a new raw key once, clears the password, and confirms revocation", async () => {
    api.createApiKey.mockResolvedValue({ data: key, api_key: "milog_secret-once" });
    api.revokeApiKey.mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    render(<AccountDashboard />);
    expect(await screen.findByText("milog_abc")).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Key name" }), "Production");
    const password = screen.getByLabelText("Current password") as HTMLInputElement;
    await user.type(password, "current-password");
    await user.click(screen.getByRole("button", { name: "Create temporary key" }));
    expect(await screen.findByTestId("one-time-api-key")).toHaveTextContent("milog_secret-once");
    expect(api.createApiKey).toHaveBeenCalledWith("Production", "current-password", "temporary");
    expect(screen.queryByLabelText("Current password")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "I saved it" }));
    expect(screen.queryByText("milog_secret-once")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "Revoke Production" }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("next API request"));
    await waitFor(() => expect(api.revokeApiKey).toHaveBeenCalledWith(key.id));
  });

  it("keeps account and subscription status available when API keys fail", async () => {
    api.listApiKeys.mockRejectedValue(new Error("Key service unavailable."));
    render(<AccountDashboard />);
    expect(await screen.findByText("evaluation", { exact: true })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Company" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Subscription" })).toBeInTheDocument();
    expect(await screen.findByText("Key service unavailable.")).toBeInTheDocument();
    expect(screen.queryByText("No API keys to show.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Subscribe" })).not.toBeInTheDocument();
  });

  it("enables permanent key creation after an account refresh confirms paid access", async () => {
    api.listApiKeys.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    render(<AccountDashboard />);
    expect(await screen.findByRole("button", { name: "Create temporary key" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Create permanent API key" })).not.toBeInTheDocument();

    api.getEntitlement.mockResolvedValue(paidEntitlement);
    await user.click(screen.getByRole("button", { name: "Refresh account status" }));

    expect(await screen.findByRole("button", { name: "Create permanent API key" })).toBeEnabled();
    expect(screen.getByText("Loading API keys…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create temporary key" })).not.toBeInTheDocument();
  });

  it("lets an admin create a permanent key and clears its secret on tenant change", async () => {
    auth.role = "admin";
    const permanentKey = { ...key, kind: "paid", expires_at: null };
    api.getEntitlement.mockResolvedValue(paidEntitlement);
    api.createApiKey.mockResolvedValue({ data: permanentKey, api_key: "paid-secret" });
    const user = userEvent.setup();
    const view = render(<AccountDashboard />);
    await screen.findByRole("button", { name: "Create permanent API key" });
    await user.type(screen.getByRole("textbox", { name: "Key name" }), "Production");
    await user.type(screen.getByLabelText("Current password"), "current-password");
    api.listApiKeys.mockResolvedValue([permanentKey]);
    await user.click(screen.getByRole("button", { name: "Create permanent API key" }));
    expect(await screen.findByTestId("one-time-api-key")).toHaveTextContent("paid-secret");
    expect(api.createApiKey).toHaveBeenCalledWith("Production", "current-password", "paid");
    expect(await screen.findByText(/permanent.*No expiry/)).toBeInTheDocument();
    auth.tenantId = "tenant-2";
    api.getEntitlement.mockResolvedValue(entitlement);
    api.listApiKeys.mockResolvedValue([]);
    view.rerender(<AccountDashboard />);
    expect(screen.queryByText("paid-secret")).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Create temporary key" })).toBeInTheDocument();
  });

  it("ignores an old tenant's delayed entitlement and keys", async () => {
    let resolveEntitlement!: (value: typeof entitlement) => void;
    let resolveKeys!: (value: (typeof key)[]) => void;
    api.getEntitlement.mockReturnValueOnce(new Promise((resolve) => { resolveEntitlement = resolve; }));
    api.listApiKeys.mockReturnValueOnce(new Promise((resolve) => { resolveKeys = resolve; }));
    const view = render(<AccountDashboard />);
    await waitFor(() => expect(api.getEntitlement).toHaveBeenCalledOnce());
    auth.tenantId = "tenant-2";
    api.getEntitlement.mockResolvedValue({ ...entitlement, state: "inactive", can_create_temporary_key: false });
    api.listApiKeys.mockResolvedValue([]);
    view.rerender(<AccountDashboard />);
    await screen.findByText("inactive", { exact: true });
    await act(async () => { resolveEntitlement(entitlement); resolveKeys([key]); });
    expect(screen.queryByText("milog_abc")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create temporary key" })).not.toBeInTheDocument();
  });
});
