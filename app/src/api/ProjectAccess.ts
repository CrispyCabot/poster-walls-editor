import type { PlanLimits } from './PlanLimits.js';

export interface ProjectAccess {
  plan: 'free' | 'pro';
  limits: PlanLimits;
  readOnly: boolean;
  readOnlyWallIds: string[];
  readOnlyPosterIds: string[];
  usage: { walls: number; posters: number; images: number };
}
