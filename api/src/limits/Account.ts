import type { BillingSummary } from '../billing/BillingSummary.js';
import type { Limits } from './Limits.js';
import type { Plan } from './plans.js';

export interface Account {
  plan: Plan;
  limits: Limits;
  billing?: BillingSummary;
}
