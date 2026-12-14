import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SubscriptionReview } from "@/components/SubscriptionReview";
import { billingQuote } from "@/tests/fixtures/billing";

describe("subscription purchase review", () => {
  beforeEach(() => vi.spyOn(Date, "now").mockReturnValue(Date.parse("2030-01-20T12:00:00Z")));
  afterEach(() => vi.restoreAllMocks());

  it("requires consent to the disclosed quote and sends references instead of authoritative amounts", async () => {
    const confirm = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<SubscriptionReview quote={billingQuote} onConfirm={confirm} onBack={vi.fn()} />);
    const button = screen.getByRole("button", { name: /Continue — first charge/ });
    expect(button).toBeDisabled();
    expect(screen.getByText("$12.34 CAD / month")).toBeInTheDocument();
    expect(screen.getByText("Synthetic tax disclosure")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", "/terms");
    expect(document.querySelector('input[type="password"]')).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox"));
    await user.click(button);
    await waitFor(() => expect(confirm).toHaveBeenCalledWith({ id: "fixture-quote-1", plan_version: "fixture-v1", terms_version: "fixture-terms-v1", recurring_payment_accepted: true }));
    expect(screen.queryByText("Subscription active")).not.toBeInTheDocument();
  });

  it("requires renewed consent for a replacement quote", async () => {
    const props = { onConfirm: vi.fn(), onBack: vi.fn() };
    const view = render(<SubscriptionReview quote={billingQuote} {...props} />);
    await userEvent.click(screen.getByRole("checkbox"));
    view.rerender(<SubscriptionReview quote={{ ...billingQuote, id: "new-quote", first_charge_at: "2030-02-03T00:00:00Z" }} {...props} />);
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("button", { name: /Continue/ })).toBeDisabled();
  });

  it("rechecks expiry at submission even if a background timer has not fired", async () => {
    const confirm = vi.fn();
    render(<SubscriptionReview quote={billingQuote} onConfirm={confirm} onBack={vi.fn()} />);
    await userEvent.click(screen.getByRole("checkbox"));
    vi.mocked(Date.now).mockReturnValue(Date.parse("2030-01-20T12:16:00Z"));
    await userEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("expired");
  });

  it("blocks incomplete commercial terms rather than filling in defaults", () => {
    render(<SubscriptionReview quote={{ ...billingQuote, retention: "" }} onConfirm={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByRole("button", { name: /Continue/ })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("unavailable");
  });

  it("disables an already expired quote immediately", () => {
    render(<SubscriptionReview quote={{ ...billingQuote, expires_at: "2029-01-01T00:00:00Z" }} onConfirm={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByRole("button", { name: /Continue/ })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("expired");
  });

  it("prevents duplicate submission while pending and recovers from failure without claiming payment", async () => {
    let reject!: (error: Error) => void;
    const confirm = vi.fn(() => new Promise<void>((_resolve, fail) => { reject = fail; }));
    const user = userEvent.setup();
    render(<SubscriptionReview quote={billingQuote} onConfirm={confirm} onBack={vi.fn()} />);
    await user.click(screen.getByRole("checkbox"));
    await user.dblClick(screen.getByRole("button", { name: /Continue/ }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.getByRole("checkbox")).toBeDisabled();
    reject(new Error("internal-provider-diagnostic"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Review the current subscription status");
    expect(screen.queryByText(/internal-provider/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue/ })).toBeEnabled();
  });
});
