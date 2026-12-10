import type { BillingInterval } from './BillingInterval.js';

/** Stored as `billing` on the user's PROFILE item; written only by the Paddle webhook. */
export interface BillingRecord {
  provider: 'paddle';
  subscriptionId: string;
  customerId: string;
  status: string;
  interval: BillingInterval | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  occurredAt: string;
}
