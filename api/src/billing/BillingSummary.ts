import type { BillingInterval } from './BillingInterval.js';

export interface BillingSummary {
  status: string;
  interval: BillingInterval | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}
