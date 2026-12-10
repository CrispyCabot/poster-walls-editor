import type { BillingRecord } from './BillingRecord.js';

export interface SubscriptionEvent {
  eventType: string;
  userId: string | null;
  productIds: string[];
  record: BillingRecord;
}
