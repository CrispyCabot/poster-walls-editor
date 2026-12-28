export { IMAGE_MAX_EDGE_PX, PLAN_LIMITS, type Plan } from '@pwe/shared';

export const ADMIN_GROUP = 'admin';

/** Shared Cognito groups (chrisbridewell-infrastructure) whose members get Pro in every app. */
export const PRO_GROUPS = ['pro', ADMIN_GROUP];

export function isPlan(value: unknown): value is 'free' | 'pro' {
  return value === 'free' || value === 'pro';
}
