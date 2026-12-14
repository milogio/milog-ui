# P1: Helcim subscriptions and account billing

Status: **In progress — account UI foundations and offline component tests implemented; billing API and Helcim integration pending**

Version: **0.2**

## Goal

Let a company owner subscribe from `/account` at any point during evaluation. Preserve the remaining evaluation period, collect a payment method and explicit recurring-payment consent now, and start monthly charges after evaluation ends. Support owners subscribing after evaluation has expired as well.

This stage follows [stage 24](./24-p1-signup-and-api-credentials.md). The first implementation increment prepares the account screen and reusable subscription/review components without enabling checkout. Implement the billing API dependency before connecting those components to live billing; the UI must never grant paid access from a browser callback.

## Progress tracker

Helcim developer test access has been requested by the user and is pending. No provider credentials are configured and no transactions have been attempted.

| Work item | Status | Evidence / next dependency |
| --- | --- | --- |
| Request Helcim developer test access | Complete | User confirmed application; approval/access pending |
| Account layout: company, subscription, account status, credentials | Complete | `components/AccountDashboard.tsx`, `components/SubscriptionPanel.tsx` |
| Independently settle entitlement and key loading | Complete | A failed or slow key list no longer hides account/subscription status; focused tests |
| Tenant-scoped account state and raw-key isolation | Complete | Remount by user/tenant/role, ignore stale reads and mutation completions; focused tests |
| Existing-contract paid-key support | Complete | Browser supports paid kind; BFF checks fresh authoritative eligibility; API remains final authority |
| Credential transition copy | Complete | Temporary expiry and producer rotation are explained; automatic continuity is not implemented |
| Subscription lifecycle presentation | Complete, offline | Synthetic fixture tests for planned states and owner-only callbacks; no live summary is wired |
| Recurring purchase review | Complete, offline | Explicit consent, disclosed terms, expiry, replacement-quote re-consent, pending/error handling; no card capture |
| Locally browsable visual preview | Complete | `/account/preview` under `npm run dev`; no login or provider access needed, 404 outside development |
| API billing handoff | Draft prepared | [API handoff](./25a-api-handoff-helcim-billing.md); final API-owned contract pending |
| UI automated validation | Complete | Contract check, lint, typecheck, full tests, production build; see execution record |
| Browser and assistive-technology review | Partial | Development preview and simulated subscribe/review/scheduled flow inspected; real authenticated account, responsive matrix, and assistive-technology review pending |
| API domain, migrations, fake-provider tests, endpoints | Pending — account not required | Implement in `milog-api`; outside this increment's writable UI project |
| Generated billing contract, BFF billing routes, auth entitlement refresh | Pending — API dependency | Publish API-owned billing contract first; existing entitlement contract is unchanged |
| Helcim adapter, card modal, subscription completion | Pending — provider test access | Validate actual request/response and account configuration |
| Webhook inbox/processing, reconciliation, retries, cancellation | Pending | API implementation, followed by provider-backed tests |
| Payment history and payment-method/cancellation UI integration | Pending | Approved contract and provider semantics |
| Pricing, usage, retention, grace, tax, credential-continuity decisions | Pending — product inputs | No sample commercial values are published |
| End-to-end validation and rollout | Pending | API + provider + product gates; live checkout remains unavailable |

The presentation types in `lib/billing.ts` are explicitly provisional and are not a claim that the deployed API exposes billing endpoints. Production `/account` supplies entitlement only and displays subscription unavailability. Test fixtures are imported only by tests; a separate development-only preview has clearly labelled synthetic data. No provider scripts, mock approval endpoint, billing environment toggle, or payment side effects were introduced.

## Repository baseline before this increment

- `components/AccountDashboard.tsx` displays API-owned entitlement, trial end, billing status, paid-through date, grace date, and API-key metadata. It has no subscription controls.
- `lib/accountApi.ts` always submits `kind: "temporary"` for key creation. `app/api/api-keys/route.ts` also rejects other kinds, even though the shared contract includes paid keys.
- `lib/accountServer.ts` and the existing BFF routes provide validated tenant sessions, safe error normalization, and no-store responses. Mutations use `assertSameOrigin`.
- `contracts/ui-api.oas.yaml` defines entitlement states `evaluation`, `paid`, `grace`, `paid_through`, `inactive`, and `suspended`; no billing endpoints exist.
- The API handover in `../milog-api/docs/milog-ui-handover.md` explicitly leaves checkout, subscription webhooks, recovery, and paid upgrades unimplemented.
- `../milog-api/app/Services/MiLog/ApiEntitlement.php` grants evaluation only when `billing_status === "none"`. Setting a scheduled subscription to active prematurely would therefore remove evaluation access. Temporary-key expiry is enforced separately and is not removed by payment.
- `MILOG_TERMS_URL` gates signup today. Retain that existing behaviour in this stage; introduce an independent billing rollout capability rather than coupling checkout to that variable.

The API owns tenants, billing records, trial policy, entitlement, and credentials. The UI remains a backend-for-frontend and presentation layer. Changes to the sibling API project are dependencies described here, not edits included with this plan.

## Agreed approach and bounded first release

- One company subscription, one monthly CAD plan, card payments, no setup fee.
- No card required to begin evaluation. Purchasing is a separate, explicit step.
- Owners manage billing; admins retain existing key-management rights. Members cannot change billing. The API enforces these rules.
- Subscribe during evaluation: save payment details now and schedule the first charge after the remaining evaluation period. Do not shorten or restart evaluation.
- Subscribe after expiry: charge on activation; paid access requires confirmed approval.
- Continue monthly until cancelled. Cancellation stops future billing; already paid access continues through its paid-through boundary.
- Build subscription management into MiLog; do not assume a ready-made Helcim customer portal exists for the required workflow.
- Defer annual billing, multiple tiers, metered overages, coupons, mid-period plan changes, automatic refunds, and bank payments.
- Monthly price, included usage, retention, grace duration, and data-deletion policy remain product decisions. Do not invent values or expose placeholder checkout prices.

## Account page experience

Split the current account screen into **Company**, **Subscription**, and **API credentials** sections. Preserve the existing navigation and one-time key display. Fetch billing independently of keys so a key-list error cannot hide billing recovery.

| API-derived situation | Subscription section | Owner action |
| --- | --- | --- |
| Evaluation, no subscription | Evaluation end, approved plan price/currency, cadence, included usage, first charge date | Subscribe |
| Payment setup in progress | Recoverable progress and checkout expiry; no success claim | Continue or retry the existing attempt |
| Subscription scheduled | “Subscription scheduled”, first charge date, recurring price, masked card summary, “Your evaluation continues until …” | Update payment method; cancel before billing starts |
| First payment being confirmed | Processing state, last checked time, explanation that confirmation is pending | Refresh status; no second Subscribe action |
| Paid | Current plan, billing period, paid-through date, next charge date, masked method, payment history | Update payment method; cancel renewal |
| Past due within grace | Payment problem, grace deadline, retry information | Update payment method |
| Cancelled with time remaining | Renewal cancelled; exact access end | View payment history; resubscribe when API permits |
| Evaluation expired or paid access ended | Access explanation and retained-data policy | Subscribe or resubscribe |
| Company suspended | Suspension explanation; no promise payment will restore access | Contact support |
| Billing unavailable | Current entitlement remains visible; actionable error | Retry status loading |

Admins and members see only billing details permitted by the API and an “Ask your company owner” explanation instead of purchase controls. Payment history, billing address, and card details are owner-only by default.

The purchase review must state the actual price, CAD currency, monthly renewal, included limits, applicable tax information, first charge date, cancellation policy, and terms version. Require explicit acceptance; record consent server-side. Suggested CTA: **“Subscribe — first charge [date]”**. Confirmation: **“Subscription scheduled. Your first monthly payment is due [date].”** Avoid calling a scheduled subscription “paid”.

Use HelcimPay.js for card capture, not custom card inputs. Treat closing the modal, verification failure, script blocking, session expiry, and delayed confirmation as recoverable states. Support keyboard operation, focus restoration, screen-reader status announcements, and narrow screens. Do not display an optimistic paid state.

## State and date rules

Keep **subscription lifecycle** separate from **service entitlement**. Proposed normalized billing states: `none`, `setup_pending`, `scheduled`, `payment_pending`, `active`, `past_due`, `cancelled`, `ended`, and `attention_required`. These are MiLog states, not assumed Helcim status strings. Preserve the existing entitlement contract unless an API change is explicitly agreed and regenerated.

1. The backend calculates the first billing date from the immutable API trial end. The browser must not submit authoritative dates, prices, customer codes, or provider plan IDs.
2. Helcim uses date-oriented subscription activation. Verify the merchant timezone and processing schedule. Choose the first supported activation date that cannot precede the exact trial-end instant, and disclose it before consent. If this creates a short gap, provide a bounded API-managed transition allowance for a confirmed scheduled subscription; do not fabricate a paid-through date.
3. Helcim plan: `type: subscription`, CAD, monthly increments of one, no setup amount, indefinite term. Keep any Helcim free-trial setting at zero because MiLog owns the trial. Verify the complete create payload against the current provider schema during the integration spike.
4. A scheduled subscription leaves trial entitlement in effect and `paid_through_at` unset. The API needs an explicit mapping that does not let provider `active` override an unpaid evaluation.
5. A verified, approved recurring purchase advances the covered billing interval once. A card verification, waiting payment, create-subscription HTTP success, or browser callback cannot grant paid access.
6. Use authoritative billing intervals and dates; do not compute a monthly period by adding 30 days. Test month-end and leap-year boundaries.
7. A renewal decline does not erase already purchased time. Apply the configured grace period at the unpaid period boundary. Configure Helcim retries and MiLog grace together.
8. Cancelling a scheduled subscription prevents the first recurring charge and preserves the original trial end. Cancelling a paid subscription prevents further renewals while preserving purchased time. Mark cancellation pending until provider confirmation; reconcile late charges and cancellation races.
9. Cancellation does not grant a fresh trial. Never allow payment to override tenant suspension. Ignore older events that would regress a newer settled period.
10. Keep login and billing recovery available after trial/paid expiry. Define read/export and retained-data access explicitly; expiry must not trigger immediate deletion.

## Ordered implementation

### 1. Confirm configuration and prove provider behaviour

- [ ] Select the price and included limits; configure an immutable local plan/version mapped to a Helcim payment plan. Store amounts as integer minor units locally and convert explicitly at provider boundaries.
- [ ] Confirm the Helcim account can use Recurring API and HelcimPay.js. Identify supported test facilities and production-origin allowlisting. Never assume a sandbox endpoint or use real customer cards in development.
- [ ] Prove verify-only card capture, customer linkage, setting the default card, delayed subscription activation, immediate activation after expiry, monthly boundaries, and cancellation of queued payments.
- [ ] Verify the server-side HelcimPay.js response-validation procedure and customer ownership checks; retain any validation secret only on the backend.
- [ ] Prove automatic recurring card charges produce usable transaction webhooks and can be correlated with the intended subscription payment. Validate declined-charge and retry behaviour.
- [ ] Verify whether provider cancellation can be scheduled. Otherwise disable future billing immediately while preserving local paid-through access; prove that queued charges are suppressed. Do not use deletion as an unverified cancellation shortcut.
- [ ] Determine tax configuration and invoice/receipt requirements with the product/accounting owner. Helcim tax settings alone are not a decision about MiLog's collection obligations.
- [ ] Resolve credential continuity, initial-payment failure grace, trial-expiry/read access, and data retention before launch.

Deliverable: a short API integration record with tested payloads, normalized statuses, timezones, failure cases, and provider limitations. Exclude secrets and card data.

### 2. API persistence and Helcim adapter

- [ ] Add tenant-scoped billing customer, subscription, checkout attempt, consent, payment ledger, webhook inbox, and operation/outbox records. Keep provider response fields separate from entitlement projection.
- [ ] Store provider customer/subscription/plan identifiers, local plan version, first charge date, status, covered-period boundaries, cancellation state, last reconciliation time, masked method summary, and safe failure codes.
- [ ] Store checkout attempts with owner/tenant, purpose, expiry, immutable quote/consent version, correlation ID, and durable operation identity. Enforce one live setup/subscription per tenant across concurrent requests and tabs.
- [ ] Bind customer and checkout references to the authenticated tenant on the backend; never accept a browser-supplied customer as proof of ownership.
- [ ] Implement create/read/update subscription, payment-method verification, cancellation, transaction lookup, and reconciliation behind a provider adapter. Retry only operations whose outcome is known to be safe.
- [ ] Subscription creation requires Helcim's documented 25-character alphanumeric idempotency key. Persist it per operation. Duplicate successful requests may be rejected rather than replaying the original response, so resolve ambiguous timeouts by reconciliation instead of generating a new key and another subscription.
- [ ] Do not hold a database transaction open across provider requests. Use durable states and a tenant lock/uniqueness constraint; recover if Helcim succeeds and local persistence fails.
- [ ] Audit owner consent, setup, cancellation, payment-method updates, provider outcome, and entitlement changes using safe IDs. Never retain PAN, CVV, raw verification payloads, checkout secrets, or API credentials in audit logs.

### 3. API contract and BFF handoff

The following paths and fields are proposals for the API project, not existing endpoints. Agree the API-owned OpenAPI contract before UI implementation.

| Proposed `/api/v1` endpoint | Responsibility |
| --- | --- |
| `GET /billing` | Return sanitized subscription summary, approved plan, trial and charge dates, freshness, and server-derived action permissions |
| `POST /billing/checkouts` | Owner-only; create/reuse a tenant-bound verification attempt and return only the public checkout token and reviewed quote |
| `POST /billing/checkouts/{id}/complete` | Owner-only; validate provider result, recheck consent/quote, and create exactly one subscription or return the existing result |
| `POST /billing/payment-method-sessions` | Owner-only; initialize card replacement for the existing tenant customer |
| `POST /billing/payment-method-sessions/{id}/complete` | Validate replacement and confirm the correct default method without creating another subscription |
| `POST /billing/subscription/cancel` | Owner-only; request idempotent cancellation and return confirmed or pending state |
| `GET /billing/payments` | Owner-only, paginated, sanitized payment history; optional verified receipt links |
| `POST /billing/webhooks` | Provider-only signed transaction notifications; independent of browser authentication and CSRF |

Suggested billing summary: `subscription_state`, `plan` (ID, version, approved price, currency, cadence, limits), `trial_ends_at`, `first_charge_at`, `next_charge_at`, `paid_through_at`, `grace_ends_at`, `cancel_requested_at`, `cancelled_at`, `payment_method` (brand/last four/expiry only), `last_synced_at`, and `actions` (`can_subscribe`, `can_cancel`, `can_update_payment_method`, `can_view_payments`). Distinguish unknown/stale values from confirmed dates. Do not expose raw provider records.

- [ ] API publishes updated `docs/ui-api.oas.yaml` and handover; sync `contracts/ui-api.oas.yaml`, regenerate `lib/generated/ui-api.ts`, and extend `lib/apiContract.ts`.
- [ ] Add same-origin `/api/billing/**` BFF routes with refreshed tenant session, API-enforced owner permission, `assertSameOrigin` on mutations, rate limits, and no-store responses. The browser never receives Helcim API credentials or UI bearer tokens.
- [ ] Extend `lib/accountApi.ts` and `lib/accountServer.ts`, or introduce dedicated `billingApi.ts`/`billingServer.ts` modules. Preserve safe validation errors and `Retry-After`.
- [ ] Add stable error codes for already subscribed, stale quote, expired checkout, setup pending, payment declined, confirmation pending, provider unavailable, and cancellation pending. A recoverable payment error must not log the user out.
- [ ] Keep provider-facing webhooks in the API, not the UI BFF. Use an HTTPS path without “Helcim”, as required by the provider's webhook documentation.

### 4. Account UI and paid credentials

- [ ] Refactor `AccountDashboard` into independently loading account/billing/key sections; likely new `SubscriptionPanel`, `SubscriptionCheckout`, `PaymentHistory`, and payment-method/cancellation dialogs.
- [ ] Show Subscribe during evaluation when `can_subscribe` is true, independent of temporary-key eligibility or exhausted key allowances. Show the reviewed first charge date before opening HelcimPay.js.
- [ ] Load the provider script only for permitted billing actions. Restrict window messages to the expected origin, iframe source, and checkout identity; complete server validation before accepting success. Clear callbacks, listeners, and ephemeral checkout tokens after close/unmount.
- [ ] Refresh both billing summary and entitlement after setup, cancellation, payment-method replacement, and on return to the account page. Use bounded polling for confirmation, with a recoverable pending screen after timeout. Prevent tenant switches from displaying another tenant's stale checkout or payment history.
- [x] Update `createApiKey`, the key POST BFF validator, and account controls to support `kind: "paid"` only when the authoritative `can_create_paid_key` allows it. Preserve current-password verification, raw-key one-time display, limits, and revocation.
- [x] Add explicit credential transition guidance. Current temporary keys have their own expiry and cannot be assumed to become permanent after subscribing. Recommended minimal first release: owner creates a paid key after payment approval and replaces the producer credential; warn about the exact temporary-key expiry and the need to rotate. If uninterrupted ingestion is required at launch, implement and test an API-owned continuity policy before release rather than promising it in UI copy. Any conversion/extension must preserve revocation, avoid reviving expired keys, and respect agreed issuance policy.
- [ ] Update auth-provider entitlement cache after confirmed changes; do not let stale session entitlement override fresh API responses.
- [ ] Follow `docs/DESIGN-GUIDELINE.md`, existing tokens, and accessible forms. Read the installed Next.js guides before writing application code, as required by `AGENTS.md`.

### 5. Webhooks, recovery, and operations

- [ ] Verify signatures against the raw request body using Helcim's current documented method. Apply timestamp/replay checks and unique webhook-ID storage; acknowledge only after durable inbox acceptance, then process asynchronously.
- [ ] A webhook contains a transaction ID, not a complete subscription lifecycle. Fetch authoritative transaction details and reconcile the corresponding subscription/payment; never advance entitlement merely because the webhook exists.
- [ ] Deduplicate ledger entries by provider transaction/payment identity and event identity. Reject mismatched tenant, amount, currency, or operation correlations for automatic fulfilment and send them to review.
- [ ] Reconcile pending checkouts, scheduled activation, renewals, failed payments, cancellations, provider dashboard edits, refunds/reversals, and missed webhooks on a documented schedule. Initial target: every five minutes for pending operations/due transitions and daily for active records, adjusted for provider rate limits and measured volume.
- [ ] Helcim owns configured automatic payment retries. MiLog owns service grace/access and trial reminders. Avoid a second charging loop; agree which system sends each billing email to prevent duplicates.
- [ ] Alert on stuck operations, failed reconciliation, overdue activation, signature failures, cancellation uncertainty, and provider/local discrepancies. Provide a support lookup by tenant with safe billing status and audited retry/reconcile actions.
- [ ] Make refund/chargeback handling explicit: record and reconcile the financial event; do not silently erase purchased time or grant access from an unrelated approval. Use a documented support policy for disputed cases in the first release.

## Validation and acceptance

Extend existing tests for `AccountDashboard`, account API/server functions, auth provider, and API-key routes. Add focused billing component/BFF tests and API tests for provider boundaries, tenant isolation, durable state, entitlement transitions, and failure recovery.

- [ ] An owner subscribes during a live trial, sees the true future charge date, is not charged early, retains trial access, and sees Scheduled after reload.
- [ ] An expired trial activates only after a confirmed approved purchase. Verification-only success, HTTP 201 with declined payment, browser success, forged messages, and waiting payments never grant paid access.
- [ ] Trial expiry during checkout is handled by re-quoting and obtaining renewed consent if the first charge date changes; no silently changed purchase terms.
- [ ] Timezone, daylight-saving, end-of-month, leap-year, and exact trial-boundary cases neither charge early nor invent paid time.
- [ ] Double click, two tabs, duplicate callbacks, provider timeout after success, process crash, and webhook-before-response create one subscription and one covered interval.
- [ ] Cancelling before activation suppresses the queued first charge and preserves trial access. Cancelling after payment preserves paid-through access and suppresses renewal, including date-boundary races.
- [ ] Renewal decline preserves purchased time, applies configured grace once, and eventually restricts ingestion; late successful recovery restores the correct interval once.
- [ ] Card replacement updates the existing subscription's default method; stale sessions and cross-tenant references cannot alter another company.
- [ ] Owner/admin/member authorization works at both UI and API boundaries. Expired service retains sign-in and permitted billing recovery. Suspended companies cannot buy their way into access.
- [ ] Paid-key creation is API-gated; temporary-key expiry and required producer rotation are clear. Legacy keys are inventoried before changing their existing bypass behaviour.
- [ ] Duplicate/out-of-order/missing webhooks, invalid signatures, reconciliation outages, refunds, and manual provider edits have deterministic recovery paths.
- [ ] Script failure, modal cancellation, offline completion, stale quote, rate limit, and refresh provide useful recovery without duplicate purchases.
- [ ] Keyboard/screen-reader flow, mobile layout, one-time raw-key handling, no-store responses, and log redaction pass review.

For implementation, run `npm run check` in the UI and the API project's required checks; then run provider-backed non-production scenarios with approved test facilities. Keep mock/component evidence distinct from end-to-end provider evidence.

## Execution record: increment 1 (no Helcim account required)

- Read the installed Next.js server/client and route-handler guides and the existing account/API handover before implementation.
- Added company/subscription sections without publishing price claims or enabling purchase actions. The prepared subscription summary and purchase review are exercised with synthetic fixtures only.
- Isolated account state by user/tenant/role; independent entitlement/key requests can succeed separately and stale results from a previous company are ignored. Raw key/password state is discarded on company or role change.
- Paid-key creation uses the existing API contract: the UI checks current eligibility, the BFF refreshes paid-key entitlement and forwards only name/kind/password, and the API still enforces issuance and step-up credentials. No local paid-entitlement setter was added.
- Added tests for unavailable checkout, early subscription with exhausted temporary-key eligibility, scheduled/pending states, role/privacy restrictions, suspension, quote disclosure/consent/expiry/re-consent, duplicate submit while pending, safe errors, paid-key boundaries, and cross-tenant state isolation.
- Prepared the API handoff with account-independent backend work, draft presentation fields, operation/ledger invariants, and provider/product blockers. The sibling API repository was inspected but not modified.
- Validation: `npm run check` passes (OpenAPI consistency, lint without warnings, typecheck, all 222 tests across 32 files, and Turbopack production build). Local planning links and `git diff --check` also pass. No browser-rendered or provider-backed validation is claimed. The remaining end-to-end acceptance checkboxes above intentionally remain pending.

## Execution record: local visual preview

- The user could not see the prepared billing visuals locally: the richer components were test-only, while the Docker-hosted UI used a built image without source mounts.
- Added `/account/preview` for development only, with explicit sample-data labelling, state/role selectors, a purchase review, and simulated scheduling/cancellation. No authentication bypass was added to the real account or API routes, and preview actions make no billing requests. The server route returns not found in production/test modes.
- Added a development-only link from the real account page and documented source hot reload versus Docker rebuild behaviour. Docker access was unavailable to the agent, so the existing container was not rebuilt or restarted.
- Started a separate localhost development server on port 3002 using Webpack/polling after a Turbopack file-watcher error. Browser inspection confirmed the preview, consent review, and simulated scheduled state with no warning/error console entries. Preview focus moves to the review on opening and to the subscription after completion.
- Added automated tests for environment gating, preview transitions without network requests, retaining trial access after pre-billing cancellation, and clearing purchase review on role changes. `npm run check` passes: contract consistency, lint, typecheck, all 227 tests across 33 files, and production build. HTTP smoke checks confirmed 200 for the development preview and 404 for the built production preview. The temporary production verification server was stopped; the development server remains on port 3002 for inspection.

## Rollout and completion gates

### Local Docker correction

The local Compose file previously selected a production-mode image while documenting an HTTP API at `host.docker.internal:8980`, causing restart loops after rebuilding. Local `compose.yaml` now explicitly selects a development Dockerfile target, sets the matching localhost browser origin, and mounts source with separate container dependency/build volumes for hot reload. Host port publication is limited to loopback. The Dockerfile's final production target, `compose.production.yaml`, runtime HTTPS validation, and production cookie policy are unchanged.

Recreate the local UI with `docker compose up -d --build --force-recreate --renew-anon-volumes ui`, then inspect `/account` or `/account/preview` at `http://localhost:3000`. Anonymous dependency volumes should be renewed when rebuilding dependencies. The existing `.env.docker` API address and session secret are not rewritten. Docker Compose configuration validation and development/production runtime tests cover the correction; actually rebuilding/restarting the user's container remains a user-run step because the agent cannot access the Docker socket.

### Production rollout

1. Deploy additive API tables, adapter, signed webhook inbox, worker, reconciliation, and monitoring with new purchases disabled.
2. Validate the agreed contract and entitlement/key transitions in non-production. Resolve provider-specific open questions from step 1.
3. Deploy the BFF/account UI behind an independent API-owned billing capability. Display no working checkout until configuration is complete.
4. Enable for an internal test company, prove scheduled and immediate activation, cancellation, renewal recovery, and credential rotation. No customer charges are authorized by this plan alone.
5. Enable for a small owner cohort, inspect operational metrics, then expand. Update `README.md`, `.env.example`, `docs/production-deployment.md`, design guidance, and the API handover with the actual configuration names and procedures.
6. Record evidence and mark this stage complete only after end-to-end gates pass.

Rollback must disable new purchases without disabling webhooks, reconciliation, billing recovery, or existing paid entitlements. A UI rollback does not cancel provider subscriptions or stop recurring charges. Keep the API compatible with the previous UI and provide an audited support cancellation path. Never rely on rolling back code to reverse a financial operation.

## Open product decisions

| Decision | Proposed starting point |
| --- | --- |
| Monthly price and included limits | Product-owned values required before checkout can be enabled |
| Trial duration | Existing API policy; do not hard-code a new duration |
| Renewals and first-payment failure grace | Choose bounded values and align to Helcim retry configuration |
| Temporary-to-paid key continuity | Explicit paid-key creation and producer rotation for minimal release; uninterrupted transition requires additional API work |
| Trial activation date granularity | Never charge before exact trial end; bounded transition allowance if provider scheduling requires it |
| Usage cap, retention, deletion, read/export after expiry | Agree and disclose before purchase |
| Tax and receipt configuration | Confirm required configuration before taking payments |
| Refunds and disputes | Publish the accepted policy; manual support handling initially |

## Provider references and evidence limits

Reviewed official documentation while preparing this plan. These establish capabilities, not proof of MiLog's integration. Confirm provider schema and account-specific behaviour during step 1.

- [Payment plans](https://devdocs.helcim.com/docs/recurring-payment-plans): subscription activation scheduling, cadence, trial and proration settings.
- [Subscribers](https://devdocs.helcim.com/docs/recurring-subscriptions): payment outcomes, default payment methods, subscription/payment correlation.
- [Create subscriptions](https://devdocs.helcim.com/reference/subscription-create): request idempotency and the distinction between creation success and payment approval.
- [Patch subscriptions](https://devdocs.helcim.com/reference/subscription-patch): subscription updates; exact cancellation semantics require an integration test.
- [HelcimPay.js overview](https://devdocs.helcim.com/docs/overview-of-helcimpayjs): hosted card capture, verification, origin allowlisting, and backend validation.
- [Webhooks](https://devdocs.helcim.com/docs/webhooks): signed transaction notifications, transaction lookup, delivery retries, and URL restrictions.
- [Failed recurring payments](https://learn.helcim.com/v1/docs/managing-failed-recurring-payments): configurable retries and customer notices.
