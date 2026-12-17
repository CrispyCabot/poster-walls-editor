import type { BillingSummary } from '../api/BillingSummary.js';

const PERIOD: Record<string, string> = { day: 'daily', week: 'weekly', month: 'monthly', year: 'yearly' };

function day(iso: string | null): string | null {
  if (iso === null) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

export function billingStatusText(billing: BillingSummary): string {
  const period = billing.interval === null ? '' : `, billed ${PERIOD[billing.interval]}`;
  const end = day(billing.currentPeriodEnd);
  switch (billing.status) {
    case 'active':
    case 'trialing':
      if (billing.cancelAtPeriodEnd) return end ? `Pro until ${end}, then Free.` : 'Pro until the end of this period, then Free.';
      return end ? `Pro${period}. Renews on ${end}.` : `Pro${period}.`;
    case 'past_due':
      return "Pro. Your last payment didn't go through; update your card to keep Pro.";
    case 'paused':
      return 'Your Pro subscription is paused.';
    default:
      return 'Your Pro subscription has ended.';
  }
}
