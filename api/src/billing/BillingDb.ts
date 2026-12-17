import type { BillingRecord } from './BillingRecord.js';

export interface BillingDb {
  getBilling(sub: string): Promise<BillingRecord | null>;
  /** Resolves false when another write landed since `previous` was read. */
  putBilling(sub: string, next: BillingRecord, previous: BillingRecord | null): Promise<boolean>;
}
