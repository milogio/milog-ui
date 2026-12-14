import type { ApiEntitlement } from "@/lib/apiContract";

// Presentation contract only. Not an extension of the deployed API contract.
// Replace with generated API types once the billing handoff is implemented.
export type SubscriptionState = "none" | "setup_pending" | "scheduled" | "payment_pending" | "active" | "past_due" | "cancelled" | "ended" | "attention_required";

export type BillingQuote = {
  id: string;
  plan_name: string;
  plan_version: string;
  amount_minor: number;
  currency: "CAD";
  interval: "month";
  included_usage: string;
  retention: string;
  tax_description: string;
  first_charge_at: string;
  expires_at: string;
  cancellation_policy: string;
  terms_version: string;
};

export type SubscriptionSummary = {
  subscription_state: SubscriptionState;
  plan_name: string | null;
  amount_minor: number | null;
  currency: "CAD";
  first_charge_at: string | null;
  next_charge_at: string | null;
  last_synced_at: string | null;
  payment_method: { brand: string; last_four: string } | null;
  actions: { can_subscribe: boolean; can_cancel: boolean; can_update_payment_method: boolean };
};

export type BillingConsent = Pick<BillingQuote, "id" | "plan_version" | "terms_version"> & { recurring_payment_accepted: true };

export function accountDate(value: string | null): string {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  // Explicit timezone avoids ambiguous charge dates and hydration differences.
  return `${date.toISOString().slice(0, 19).replace("T", " ")} UTC`;
}

export function monthlyPrice(amountMinor: number | null): string {
  if (amountMinor === null || !Number.isSafeInteger(amountMinor) || amountMinor < 0) return "Price unavailable";
  return `${new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(amountMinor / 100)} CAD / month`;
}

export function subscriptionMessage(state: SubscriptionState | undefined, entitlement: ApiEntitlement | null): string {
  if (entitlement?.state === "suspended") return "This company is suspended. Contact support to review access.";
  switch (state) {
    case "setup_pending": return "Subscription setup is in progress. Payment and paid access have not been confirmed.";
    case "scheduled": return "Your subscription is scheduled. Your remaining evaluation continues until its original end date.";
    case "payment_pending": return "Your payment is being confirmed. Paid access will appear after confirmation.";
    case "active": return "Your subscription is active. Service access follows the account status shown below.";
    case "past_due": return "A payment needs attention. Update your payment method to resolve the billing issue.";
    case "cancelled": return "Renewal is cancelled. Any remaining evaluation or paid access continues until its displayed end date.";
    case "ended": return "Your subscription has ended.";
    case "attention_required": return "Your subscription needs review. Contact support for help.";
    default: return entitlement?.state === "evaluation"
      ? "You are evaluating MiLog. No paid subscription has been confirmed."
      : "Review your account status and access dates below.";
  }
}
