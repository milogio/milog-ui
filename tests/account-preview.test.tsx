import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AccountPreviewPage from "@/app/account/preview/page";
import { AccountBillingPreview } from "@/components/AccountBillingPreview";

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));

describe("local account billing preview", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it.each(["production", "test"])("returns not found in %s", (environment) => {
    vi.stubEnv("NODE_ENV", environment);
    expect(() => AccountPreviewPage()).toThrow("NEXT_NOT_FOUND");
  });

  it("renders a clearly labelled development page without requiring an account", async () => {
    vi.stubEnv("NODE_ENV", "development");
    render(AccountPreviewPage());
    expect(await screen.findByText("Development preview — simulated account")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Subscribe" })).toBeInTheDocument();
  });

  it("shows the purchase review and scheduled state without making network requests", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();
    render(<AccountBillingPreview now={Date.UTC(2030, 0, 20)} />);
    await user.click(screen.getByRole("button", { name: "Subscribe" }));
    expect(screen.getByRole("heading", { name: "Review subscription" })).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /Continue — first charge/ }));
    expect(screen.getByText("Subscription scheduled", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText(/No payment was submitted and no subscription was created/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel before billing starts" }));
    const account = screen.getByRole("region", { name: "Account status" });
    expect(within(account).getByText("evaluation", { exact: true })).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("switches scenarios and roles while discarding an open purchase review", async () => {
    const user = userEvent.setup();
    render(<AccountBillingPreview now={Date.UTC(2030, 0, 20)} />);
    await user.click(screen.getByRole("button", { name: "Subscribe" }));
    await user.selectOptions(screen.getByLabelText("Preview role"), "member");
    expect(screen.queryByRole("heading", { name: "Review subscription" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Subscribe" })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Preview state"), "past_due");
    expect(screen.getByText("Payment overdue", { selector: "p" })).toBeInTheDocument();
    expect(screen.queryByText(/Visa ending/)).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Preview role"), "owner");
    expect(screen.getByRole("button", { name: "Update payment method" })).toBeInTheDocument();
  });
});
