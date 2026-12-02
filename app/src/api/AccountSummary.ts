import type { PlanLimits } from './PlanLimits.js';

export interface AccountSummary {
  plan: 'free' | 'pro';
  limits: PlanLimits;
  usage: { projects: number; images: number; uploadsThisHour: number };
  readOnlyProjectIds: string[];
}
