import type { ApiEntitlement, ApiTenantRole } from "@/lib/apiContract";
import { accountDate, monthlyPrice, subscriptionMessage, type SubscriptionSummary } from "@/lib/billing";

// Optional summary/actions are for the forthcoming API integration. Production
// currently supplies entitlement only, so no purchase action can be displayed.
export function SubscriptionPanel({ entitlement, role, summary, onSubscribe, onCancel, onUpdatePaymentMethod }: {
  entitlement: ApiEntitlement | null;
  role: ApiTenantRole;
  summary?: SubscriptionSummary;
  onSubscribe?: () => void;
  onCancel?: () => void;
  onUpdatePaymentMethod?: () => void;
}) {
  const owner = role === "owner";
  const suspended = entitlement?.state === "suspended";
  // Never offer another purchase while setup/payment confirmation is pending.
  const canSubscribe = owner && !suspended && entitlement !== null && summary?.actions.can_subscribe
    && ["none", "ended", "cancelled"].includes(summary.subscription_state);
  const labels: Record<SubscriptionSummary["subscription_state"], string> = {
    none: "No subscription", setup_pending: "Setup in progress", scheduled: "Subscription scheduled",
    payment_pending: "Confirming payment", active: "Subscription active", past_due: "Payment overdue",
    cancelled: "Renewal cancelled", ended: "Subscription ended", attention_required: "Review required",
  };

  return (
    <section className="mt-6 rounded-xl border border-border bg-card p-6 shadow-soft" aria-labelledby="subscription-heading">
      <h2 id="subscription-heading" tabIndex={-1} className="text-lg font-semibold">Subscription</h2>
      {summary ? <p className="mt-3 font-medium" role="status">{suspended ? "Company suspended" : labels[summary.subscription_state]}</p> : null}
      <p className="mt-3 text-sm text-muted-foreground">{subscriptionMessage(summary?.subscription_state, entitlement)}</p>
      {!summary ? <p className="mt-3 text-sm text-muted-foreground">Self-service subscriptions are not available yet.</p> : (
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Plan</dt><dd className="mt-1">{summary.plan_name ?? "Not selected"}</dd></div>
          <div><dt className="text-muted-foreground">Monthly price</dt><dd className="mt-1">{monthlyPrice(summary.amount_minor)}</dd></div>
          <div><dt className="text-muted-foreground">First charge</dt><dd className="mt-1">{accountDate(summary.first_charge_at)}</dd></div>
          <div><dt className="text-muted-foreground">Next charge</dt><dd className="mt-1">{accountDate(summary.next_charge_at)}</dd></div>
          {owner && summary.payment_method ? <div><dt className="text-muted-foreground">Payment method</dt><dd className="mt-1">{summary.payment_method.brand} ending in {summary.payment_method.last_four}</dd></div> : null}
          <div><dt className="text-muted-foreground">Billing last checked</dt><dd className="mt-1">{accountDate(summary.last_synced_at)}</dd></div>
        </dl>
      )}
      {!owner ? <p className="mt-3 text-sm text-muted-foreground">Ask your company owner to manage the subscription.</p> : null}
      {owner && summary ? <div className="mt-5 flex flex-wrap gap-3">
        {canSubscribe && onSubscribe ? <button className="btn btn-primary" onClick={onSubscribe}>Subscribe</button> : null}
        {summary.actions.can_update_payment_method && onUpdatePaymentMethod ? <button className="btn btn-secondary" onClick={onUpdatePaymentMethod}>Update payment method</button> : null}
        {summary.actions.can_cancel && onCancel ? <button className="btn btn-secondary" onClick={onCancel}>{summary.subscription_state === "scheduled" ? "Cancel before billing starts" : "Cancel renewal"}</button> : null}
      </div> : null}
    </section>
  );
}
