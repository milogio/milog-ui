import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SubscriptionPanel } from "@/components/SubscriptionPanel";
import { evaluationEntitlement, subscriptionSummary } from "@/tests/fixtures/billing";

describe("subscription presentation before provider integration", () => {
  it("keeps checkout unavailable without an API summary and action handler", () => {
    render(<SubscriptionPanel role="owner" entitlement={evaluationEntitlement} />);
    expect(screen.getByText("Self-service subscriptions are not available yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Subscribe" })).not.toBeInTheDocument();
    expect(screen.queryByText(/\$\d/)).not.toBeInTheDocument();
  });

  it("offers early subscription even when temporary-key issuance is exhausted", async () => {
    const subscribe = vi.fn();
    render(<SubscriptionPanel role="owner" entitlement={evaluationEntitlement} summary={subscriptionSummary} onSubscribe={subscribe} />);
    await userEvent.click(screen.getByRole("button", { name: "Subscribe" }));
    expect(subscribe).toHaveBeenCalledOnce();
    expect(screen.getByText("$12.34 CAD / month")).toBeInTheDocument();
    expect(screen.getByText("2030-02-02 00:00:00 UTC")).toBeInTheDocument();
  });

  it.each(["admin", "member"] as const)("withholds billing actions and card details from %s", (role) => {
    render(<SubscriptionPanel role={role} entitlement={evaluationEntitlement} summary={{
      ...subscriptionSummary, payment_method: { brand: "Visa", last_four: "4242" },
      actions: { can_subscribe: true, can_cancel: true, can_update_payment_method: true },
    }} onSubscribe={vi.fn()} onCancel={vi.fn()} onUpdatePaymentMethod={vi.fn()} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/4242/)).not.toBeInTheDocument();
    expect(screen.getByText(/Ask your company owner/)).toBeInTheDocument();
  });

  it.each(["setup_pending", "scheduled", "payment_pending", "active", "past_due", "attention_required"] as const)("does not repeat checkout while %s", (state) => {
    render(<SubscriptionPanel role="owner" entitlement={evaluationEntitlement} summary={{ ...subscriptionSummary, subscription_state: state }} onSubscribe={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Subscribe" })).not.toBeInTheDocument();
  });

  it("distinguishes a scheduled subscription from paid access and allows cancellation", async () => {
    const cancel = vi.fn();
    render(<SubscriptionPanel role="owner" entitlement={evaluationEntitlement} summary={{
      ...subscriptionSummary, subscription_state: "scheduled", actions: { can_subscribe: false, can_cancel: true, can_update_payment_method: true },
    }} onCancel={cancel} onUpdatePaymentMethod={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Subscription scheduled");
    expect(screen.getByText(/remaining evaluation continues/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel before billing starts" }));
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("cannot offer payment as a way to bypass suspension", () => {
    render(<SubscriptionPanel role="owner" entitlement={{ ...evaluationEntitlement, state: "suspended" }} summary={subscriptionSummary} onSubscribe={vi.fn()} />);
    expect(screen.getByText(/company is suspended/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Subscribe" })).not.toBeInTheDocument();
  });
});
