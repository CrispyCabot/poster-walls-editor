import type { BillingSummary } from '../billing/BillingSummary.js';
import type { Limits } from '../limits/Limits.js';
import type { Plan } from '../limits/plans.js';

export interface ExportedAccount {
  sub: string;
  email: string | null;
  plan: Plan;
  limits: Limits;
  usage: { projects: number; uploadedImages: number };
  billing: BillingSummary | null;
}
