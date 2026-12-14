"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SubscriptionPanel } from "@/components/SubscriptionPanel";
import { SubscriptionReview } from "@/components/SubscriptionReview";
import type { ApiEntitlement, ApiTenantRole } from "@/lib/apiContract";
import { accountDate, type BillingQuote, type SubscriptionState, type SubscriptionSummary } from "@/lib/billing";

const scenarios = ["evaluation", "scheduled", "payment_pending", "active", "past_due", "cancelled", "ended", "suspended", "unavailable"] as const;
type Scenario = typeof scenarios[number];
const scenarioLabels: Record<Scenario, string> = {
  evaluation: "Evaluation — subscribe early", scheduled: "Subscription scheduled", payment_pending: "Payment confirmation pending",
  active: "Paid subscription", past_due: "Payment overdue", cancelled: "Renewal cancelled", ended: "Access ended",
  suspended: "Company suspended", unavailable: "Billing unavailable",
};

// Preview-only values. Never imported by the account dashboard or API routes.
// Access is restricted by the server page to NODE_ENV=development.
function previewData(scenario: Scenario, now: number, cancelledDuringEvaluation: boolean): { entitlement: ApiEntitlement; summary?: SubscriptionSummary; quote: BillingQuote } {
  const date = (days: number) => new Date(now + days * 86_400_000).toISOString();
  const paid = ["active", "past_due", "cancelled"].includes(scenario) && !cancelledDuringEvaluation;
  const trial = ["evaluation", "scheduled", "unavailable"].includes(scenario) || cancelledDuringEvaluation;
  const entitlement: ApiEntitlement = {
    state: scenario === "suspended" ? "suspended" : scenario === "past_due" ? "grace" : scenario === "cancelled" && paid ? "paid_through" : paid ? "paid" : trial ? "evaluation" : "inactive",
    trial_ends_at: date(trial ? 7 : -7), billing_status: scenario === "cancelled" ? "canceled" : paid ? scenario : "none",
    paid_through_at: paid ? date(scenario === "past_due" ? -1 : 30) : null,
    grace_ends_at: scenario === "past_due" ? date(5) : null,
    can_create_temporary_key: trial, can_create_paid_key: scenario === "active",
  };
  const state: SubscriptionState = scenario === "evaluation" || scenario === "suspended" || scenario === "unavailable" ? "none" : scenario;
  return {
    entitlement,
    summary: scenario === "unavailable" ? undefined : {
      subscription_state: state, plan_name: "Sample monthly plan", amount_minor: 2500, currency: "CAD",
      first_charge_at: date(trial ? 7 : -30), next_charge_at: scenario === "cancelled" || scenario === "ended" ? null : date(scenario === "past_due" ? -1 : trial ? 7 : 30),
      last_synced_at: date(0), payment_method: ["evaluation", "ended", "suspended"].includes(scenario) ? null : { brand: "Visa", last_four: "4242" },
      actions: {
        can_subscribe: scenario === "evaluation" || scenario === "ended",
        can_cancel: ["scheduled", "active", "past_due"].includes(scenario),
        can_update_payment_method: ["scheduled", "active", "past_due"].includes(scenario),
      },
    },
    quote: {
      id: `preview-${scenario}`, plan_name: "Sample monthly plan", plan_version: "preview-only", amount_minor: 2500, currency: "CAD", interval: "month",
      included_usage: "Sample allowance — commercial limits pending", retention: "Sample retention — policy pending",
      tax_description: "Sample only — actual tax configuration pending", first_charge_at: date(trial ? 7 : 0), expires_at: date(1),
      cancellation_policy: "Sample policy: cancel before the first charge to prevent billing. Later cancellation stops future renewals while preserving purchased time.",
      terms_version: "preview-only",
    },
  };
}

export function AccountBillingPreview({ now: initialNow }: { now?: number } = {}) {
  const [now, setNow] = useState(initialNow ?? null);
  useEffect(() => {
    if (initialNow !== undefined) return;
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, [initialNow]);
  if (now === null) return <p role="status" className="p-6">Loading account preview…</p>;
  return <PreviewContent now={now} />;
}

function PreviewContent({ now }: { now: number }) {
  const [scenario, setScenario] = useState<Scenario>("evaluation");
  const [role, setRole] = useState<ApiTenantRole>("owner");
  const [review, setReview] = useState(false);
  const [notice, setNotice] = useState("");
  const [cancelledDuringEvaluation, setCancelledDuringEvaluation] = useState(false);
  const subscribeButton = useRef<HTMLDivElement>(null);
  const reviewHeading = useRef<HTMLDivElement>(null);
  const { entitlement, summary, quote } = previewData(scenario, now, cancelledDuringEvaluation);

  function changeScenario(value: Scenario) {
    setScenario(value);
    setCancelledDuringEvaluation(false);
    setReview(false);
    setNotice("");
  }

  function showReview() {
    setReview(true);
    setNotice("");
    requestAnimationFrame(() => reviewHeading.current?.querySelector<HTMLElement>("h2")?.focus());
  }

  function closeReview() {
    setReview(false);
    requestAnimationFrame(() => subscribeButton.current?.querySelector<HTMLButtonElement>("button")?.focus());
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 md:px-6">
      <div className="rounded-xl border border-level-warn/40 bg-level-warn/10 p-5">
        <p className="font-semibold">Development preview — simulated account</p>
        <p className="mt-2 text-sm">All company, price, card, and policy details below are sample data. No payment requests or account changes are made.</p>
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <div><p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Sample company</p><h1 className="mt-2 text-2xl font-semibold">Account and billing preview</h1></div>
        <Link className="btn btn-secondary" href="/account">Open real account</Link>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="space-y-2 text-sm"><span className="block">Preview state</span><select className="input" value={scenario} onChange={(event) => changeScenario(event.target.value as Scenario)}>
          {scenarios.map((value) => <option key={value} value={value}>{scenarioLabels[value]}</option>)}
        </select></label>
        <label className="space-y-2 text-sm"><span className="block">Preview role</span><select className="input" value={role} onChange={(event) => { setRole(event.target.value as ApiTenantRole); setReview(false); setNotice(""); }}>
          <option value="owner">Owner</option><option value="admin">Admin</option><option value="member">Member</option>
        </select></label>
      </div>
      <section className="mt-8 rounded-xl border border-border bg-card p-6 shadow-soft" aria-labelledby="preview-company-heading">
        <h2 id="preview-company-heading" className="text-lg font-semibold">Company</h2>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2"><div><dt className="text-muted-foreground">Company name</dt><dd className="mt-1">Sample company</dd></div><div><dt className="text-muted-foreground">Your role</dt><dd className="mt-1 capitalize">{role}</dd></div></dl>
      </section>
      <div ref={subscribeButton}>
        <SubscriptionPanel entitlement={entitlement} role={role} summary={summary} onSubscribe={showReview}
          onCancel={() => { setCancelledDuringEvaluation(scenario === "scheduled"); setScenario("cancelled"); setNotice("Preview: cancellation displayed. No subscription was changed."); }}
          onUpdatePaymentMethod={() => setNotice("Preview: payment-method capture will use Helcim after the integration is available. No card details are collected here.")} />
      </div>
      {review && role === "owner" ? <div ref={reviewHeading}>
        <SubscriptionReview quote={quote} onBack={closeReview} onConfirm={async () => {
          setReview(false);
          setScenario("scheduled");
          setNotice("Preview: subscription scheduled. No payment was submitted and no subscription was created.");
          requestAnimationFrame(() => subscribeButton.current?.querySelector<HTMLElement>("h2")?.focus());
        }} />
      </div> : null}
      {notice ? <p role="status" className="mt-5 rounded-lg border border-border p-4 text-sm">{notice}</p> : null}
      <section className="mt-6 rounded-xl border border-border bg-card p-6 shadow-soft" aria-labelledby="preview-access-heading">
        <h2 id="preview-access-heading" className="text-lg font-semibold">Account status</h2>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">State</dt><dd className="mt-1 capitalize">{entitlement.state.replaceAll("_", " ")}</dd></div>
          <div><dt className="text-muted-foreground">Evaluation ends</dt><dd className="mt-1">{accountDate(entitlement.trial_ends_at)}</dd></div>
          <div><dt className="text-muted-foreground">Paid through</dt><dd className="mt-1">{accountDate(entitlement.paid_through_at)}</dd></div>
          <div><dt className="text-muted-foreground">Grace ends</dt><dd className="mt-1">{accountDate(entitlement.grace_ends_at)}</dd></div>
        </dl>
      </section>
      <section className="mt-6 rounded-xl border border-border bg-card p-6 shadow-soft" aria-labelledby="preview-keys-heading">
        <h2 id="preview-keys-heading" className="text-lg font-semibold">API credentials</h2>
        <p className="mt-3 text-sm text-muted-foreground">Temporary keys retain their expiry. After confirmed payment, create a permanent API key and replace the credential in your application.</p>
        <p className="mt-3 text-sm">Credential creation is disabled in this preview. Use the real account page to manage API keys.</p>
      </section>
    </main>
  );
}
