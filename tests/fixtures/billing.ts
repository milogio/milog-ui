import type { ApiEntitlement } from "@/lib/apiContract";
import type { BillingQuote, SubscriptionSummary } from "@/lib/billing";

// Synthetic UI fixtures only. These are not approved MiLog commercial terms.
export const evaluationEntitlement: ApiEntitlement = {
  state: "evaluation", trial_ends_at: "2030-02-01T12:00:00Z", billing_status: "none",
  paid_through_at: null, grace_ends_at: null, can_create_temporary_key: false, can_create_paid_key: false,
};

export const subscriptionSummary: SubscriptionSummary = {
  subscription_state: "none", plan_name: "Fixture plan", amount_minor: 1234, currency: "CAD",
  first_charge_at: "2030-02-02T00:00:00Z", next_charge_at: null, last_synced_at: "2030-01-20T12:00:00Z",
  payment_method: null, actions: { can_subscribe: true, can_cancel: false, can_update_payment_method: false },
};

export const billingQuote: BillingQuote = {
  id: "fixture-quote-1", plan_name: "Fixture plan", plan_version: "fixture-v1", amount_minor: 1234,
  currency: "CAD", interval: "month", included_usage: "Synthetic usage allowance", retention: "Synthetic retention policy",
  tax_description: "Synthetic tax disclosure", first_charge_at: "2030-02-02T00:00:00Z", expires_at: "2030-01-20T12:15:00Z",
  cancellation_policy: "Cancel before the first charge to prevent billing. Later cancellation stops future renewals.",
  terms_version: "fixture-terms-v1",
};
