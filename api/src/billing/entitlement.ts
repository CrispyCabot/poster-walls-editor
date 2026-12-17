import type { BillingRecord } from './BillingRecord.js';
import type { BillingSummary } from './BillingSummary.js';

/** past_due keeps Pro while Paddle retries the payment; it moves to canceled if every retry fails. */
const PRO_STATUSES = new Set(['active', 'trialing', 'past_due']);

export function grantsPro(billing: BillingRecord | null | undefined): boolean {
  return billing != null && PRO_STATUSES.has(billing.status);
}

/** Returns the record to store, or null when the event is stale or would demote a live subscription. */
export function nextBilling(current: BillingRecord | null, incoming: BillingRecord): BillingRecord | null {
  if (current === null) return incoming;
  if (current.subscriptionId === incoming.subscriptionId) {
    return incoming.occurredAt > current.occurredAt ? incoming : null;
  }
  if (grantsPro(incoming)) return incoming;
  if (grantsPro(current)) return null;
  return incoming.occurredAt > current.occurredAt ? incoming : null;
}

export function toBillingSummary(billing: BillingRecord): BillingSummary {
  return {
    status: billing.status,
    interval: billing.interval,
    currentPeriodEnd: billing.currentPeriodEnd,
    cancelAtPeriodEnd: billing.cancelAtPeriodEnd,
  };
}

export function isBillingRecord(value: unknown): value is BillingRecord {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    v.provider === 'paddle' &&
    typeof v.subscriptionId === 'string' &&
    typeof v.customerId === 'string' &&
    typeof v.status === 'string' &&
    typeof v.occurredAt === 'string'
  );
}
