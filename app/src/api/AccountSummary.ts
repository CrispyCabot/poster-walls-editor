import type { BillingSummary } from './BillingSummary.js';
import type { PlanLimits } from './PlanLimits.js';

export interface AccountSummary {
  plan: 'free' | 'pro';
  limits: PlanLimits;
  billing: BillingSummary | null;
  usage: { projects: number; images: number; uploadsThisHour: number };
  readOnlyProjectIds: string[];
}
