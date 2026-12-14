# Stage 25 API handoff: company subscriptions

Status: **Draft for API implementation — no billing endpoint is deployed or consumed by the UI yet**

This handoff accompanies [plan 25](./25-p1-helcim-subscriptions.md). The writable project for the current implementation is `milog-ui`; backend persistence and billing services belong in `milog-api`. A Helcim account is not required to implement the domain layer, persistence, authenticated endpoints against a fake provider, or failure/entitlement tests. Real provider payloads and lifecycle behaviour still require test access.

## Work already prepared in the UI

- `lib/billing.ts`: presentation-only summary, quote, and consent types. These deliberately do not extend the deployed OpenAPI contract.
- `components/SubscriptionPanel.tsx`: unavailable, scheduled, pending, active, past-due, cancelled, ended, and review states. Purchase actions require owner role, API permissions, a non-suspended entitlement, and an integration callback.
- `components/SubscriptionReview.tsx`: complete commercial disclosures, recurring-payment acceptance, expiry checks, re-consent on replacement quote, and duplicate-submit prevention while pending. It collects no card data and cannot grant service access.
- `/account`: company/subscription/account-status/key sections, independently settled entitlement/key reads, tenant-scoped remounting, and paid-key creation gated by fresh API entitlement in the BFF.
- `tests/fixtures/billing.ts`: synthetic data for component tests only; never use these prices or terms in production configuration.

The real account page supplies only the existing entitlement to the panel. It does not pass fixture summaries, mount the review, call proposed endpoints, or load provider scripts. `/account/preview` separately exercises labelled synthetic states in development only and returns 404 in production. No billing environment toggle exists yet. Checkout availability must come from the implemented API capability and approved plan, not a client variable.

## Backend tasks that do not need test access

1. Add plan versions, a tenant-to-provider customer mapping, subscriptions, expiring checkout attempts, consent records, payment ledger, webhook inbox, and durable provider operations. Use additive migrations with rollback tests; retain the existing entitlement projection.
2. Introduce a provider interface and a **test-only** fake implementation. Fake approval must be available only in automated tests; a production/default adapter fails closed until configured. No API endpoint may let a browser select the fake provider or force an outcome.
3. Implement tenant-bound billing read/setup/complete/cancel/card-update endpoints using the agreed contract. Read permissions may differ by role, but only owners can mutate billing or read payment/card details.
4. Enforce quote expiry, immutable plan/terms versions, consent, server-derived first billing dates, and one live company subscription. Never accept client prices, dates, provider customer IDs, or entitlement booleans.
5. Implement deterministic entitlement projection from confirmed ledger outcomes. Scheduled/unpaid subscriptions preserve evaluation and cannot activate paid keys. Paid intervals advance once; cancellation preserves purchased time and suspension always wins.
6. Test concurrent setup, ambiguous provider success, repeated notifications, delayed delivery, reconciliation, cancellation races, and expiry without a real Helcim call. Keep provider-specific conformance tests pending until access arrives.
7. Publish the API-owned `docs/ui-api.oas.yaml` and updated handover. Then sync/generated types and connect the prepared UI components through the BFF. Do not hand-edit generated files.

## Proposed read and quote shapes

Use the presentation types as a starting point; the final API contract owns field names and response normalization.

| Object | Proposed fields |
| --- | --- |
| Subscription summary | `subscription_state`, nullable `plan_name`/`amount_minor`, `currency: CAD`, nullable `first_charge_at`/`next_charge_at`/`last_synced_at`, owner-only masked `payment_method`, action booleans |
| Quote | Immutable `id`, `plan_name`, `plan_version`, integer `amount_minor`, `currency: CAD`, `interval: month`, `included_usage`, `retention`, `tax_description`, `first_charge_at`, `expires_at`, `cancellation_policy`, `terms_version` |
| Consent reference | Quote `id`, `plan_version`, `terms_version`, `recurring_payment_accepted: true`; identity and tenant come from the bearer session |

All timestamps must include an explicit timezone. The UI displays exact UTC charge dates; the API owns the Helcim merchant-timezone conversion and no-early-charge rule. Use null for unknown values instead of a zero date or guessed date. Quote IDs must change whenever displayed purchase terms change, even if the plan version is unchanged.

The consent reference is collected before card capture. The eventual checkout completion request also needs the tenant-bound checkout attempt ID and Helcim's verification response, which the API must validate. The current UI review's callback is only a UI boundary; resolving it is not payment approval or a subscription grant.

The API must expose explicit rollout/readiness and stale-state semantics before integration. A valid read response must not automatically enable purchases: plan approval, provider configuration, owner role, tenant status, unresolved operations, and rollout cohort all affect action eligibility.

## Financial and concurrency invariants

- At most one nonterminal setup/subscription per tenant. Enforce this with database constraints/locks and a durable operation state, not a disabled browser button.
- Persist provider operation identity and the documented create-subscription idempotency key before sending a request. A timeout after success must enter reconciliation, not create another subscription with a new key.
- Store money in integer minor units locally; do explicit provider conversions and exact amount/currency checks. Never use floating-point accumulation for the ledger.
- Keep a unique provider transaction/payment identity in the ledger. Multiple webhook IDs about the same payment must not extend access again.
- Use immutable covered intervals, monotonic projection, and explicit correction events. An old decline cannot revoke a newer successful period.
- Durable acceptance precedes webhook acknowledgement; provider reads occur outside long-held database transactions. A worker can safely recover after restart.
- Scheduled status is separate from entitlement billing status. Existing `ApiEntitlement::state()` grants evaluation only with `billing_status: none`, so preserve that condition or deliberately update/test the mapping before writing new statuses.
- A verification-only transaction is not a paid purchase. Neither subscription creation status nor waiting payments grant paid time.
- Key creation remains backend-authoritative at the moment of issuance. Never trust the BFF's earlier eligibility read as final authorization.

## Contract and error handoff

Endpoint proposals remain in plan 25. Include response bodies and stable operation IDs for successful, pending, and failed outcomes before UI integration. Use the current API error envelope and safe codes including `already_subscribed`, `stale_quote`, `checkout_expired`, `setup_pending`, `payment_declined`, `confirmation_pending`, `provider_unavailable`, and `cancellation_pending`. Preserve validation errors, 401/403 semantics, and rate-limit headers.

A payment-method replacement must reuse the tenant's customer and subscription. Cancellation retries must target the existing subscription and must not create another one. Returning HTTP 2xx for accepted work must distinguish pending from confirmed cancellation.

The payment-history response must be owner-only, paginated, allowlisted, and free of provider secrets or card data beyond approved masking. Any hosted receipt URL needs a validated origin and scheme before browser rendering.

## Pending provider checks and product inputs

Helcim test access has been requested by the user. Still pending: account credentials, verify-response validation, default-card assignment, delayed activation timezone, first/renewal payment correlation, queued-charge cancellation semantics, and configured retries. No claim of provider-backed verification has been made.

Product inputs remain: monthly price, usage allowance, retention, tax/receipt setup, retry/grace durations, expired-account read/export access, and whether first release requires uninterrupted credential continuity. Current temporary keys keep their expiry, and the prepared UI tells owners to create and install a paid key after trusted approval.
