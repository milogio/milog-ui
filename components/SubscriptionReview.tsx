"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { accountDate, monthlyPrice, type BillingConsent, type BillingQuote } from "@/lib/billing";

// A review of an API-issued quote, not a card form or a payment confirmation.
// Mount keyed by quote ID/version when the API integration is available.
export function SubscriptionReview({ quote, onConfirm, onBack }: {
  quote: BillingQuote;
  onConfirm: (consent: BillingConsent) => Promise<void>;
  onBack: () => void;
}) {
  return <QuoteReview key={`${quote.id}:${quote.plan_version}:${quote.terms_version}`} quote={quote} onConfirm={onConfirm} onBack={onBack} />;
}

function QuoteReview({ quote, onConfirm, onBack }: Parameters<typeof SubscriptionReview>[0]) {
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(() => !Number.isFinite(Date.parse(quote.expires_at)) || Date.now() >= Date.parse(quote.expires_at));
  const expiry = Date.parse(quote.expires_at);
  const valid = quote.currency === "CAD" && quote.interval === "month" && Number.isSafeInteger(quote.amount_minor)
    && quote.amount_minor >= 0 && Number.isFinite(expiry) && Number.isFinite(Date.parse(quote.first_charge_at))
    && [quote.id, quote.plan_name, quote.plan_version, quote.included_usage, quote.retention, quote.tax_description,
      quote.cancellation_policy, quote.terms_version].every((value) => value.trim().length > 0);

  useEffect(() => {
    // Recheck on submit as well: background tabs may throttle timers.
    const timer = window.setInterval(() => setExpired(!Number.isFinite(expiry) || Date.now() >= expiry), 1_000);
    return () => window.clearInterval(timer);
  }, [expiry]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !accepted || !valid) return;
    if (Date.now() >= expiry) {
      setExpired(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      // The backend must revalidate this quote and store consent. Never submit
      // an authoritative price/date or infer paid entitlement from resolution.
      await onConfirm({ id: quote.id, plan_version: quote.plan_version, terms_version: quote.terms_version, recurring_payment_accepted: true });
    } catch {
      setError("Unable to continue subscription setup. Review the current subscription status before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 rounded-xl border border-border bg-card p-6 shadow-soft" aria-labelledby="review-heading">
      <h2 id="review-heading" tabIndex={-1} className="text-lg font-semibold">Review subscription</h2>
      <p className="mt-3 text-sm text-muted-foreground">Review the recurring payment terms before continuing to payment details.</p>
      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
        <div><dt className="text-muted-foreground">Plan</dt><dd className="mt-1">{quote.plan_name}</dd></div>
        <div><dt className="text-muted-foreground">Recurring price</dt><dd className="mt-1">{monthlyPrice(quote.amount_minor)}</dd></div>
        <div><dt className="text-muted-foreground">First charge</dt><dd className="mt-1">{accountDate(quote.first_charge_at)}</dd></div>
        <div><dt className="text-muted-foreground">Included usage</dt><dd className="mt-1">{quote.included_usage}</dd></div>
        <div><dt className="text-muted-foreground">Retention</dt><dd className="mt-1">{quote.retention}</dd></div>
        <div><dt className="text-muted-foreground">Taxes</dt><dd className="mt-1">{quote.tax_description}</dd></div>
      </dl>
      <p className="mt-4 text-sm">{quote.cancellation_policy}</p>
      <p className="mt-3 text-sm text-muted-foreground">Your evaluation keeps its original end date. Adding payment details does not confirm a paid billing period.</p>
      <form className="mt-5 space-y-4" onSubmit={(event) => void submit(event)}>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={accepted} required disabled={busy} onChange={(event) => setAccepted(event.target.checked)} />
          <span>I authorize monthly recurring payments at the price and first charge date shown above and accept the <Link className="underline" href="/terms">Terms of Service</Link> (version {quote.terms_version}).</span>
        </label>
        {!valid || expired ? <p role="alert" className="text-sm text-destructive-foreground">This offer is unavailable or has expired. Go back to request the current subscription terms.</p> : null}
        {error ? <p role="alert" className="text-sm text-destructive-foreground">{error}</p> : null}
        {busy ? <p role="status" className="text-sm">Continuing subscription setup…</p> : null}
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-primary" disabled={!valid || !accepted || expired || busy}>Continue — first charge {accountDate(quote.first_charge_at)}</button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={onBack}>Back to subscription</button>
        </div>
      </form>
    </section>
  );
}
