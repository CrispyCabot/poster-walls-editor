import type { Limits } from './Limits.js';

export type Plan = 'free' | 'pro';

const MB = 1024 * 1024;

export const PLAN_LIMITS: Record<Plan, Limits> = {
  free: {
    projects: 5,
    wallsPerProject: 1,
    postersPerProject: 50,
    images: 5,
    uploadBytes: 10 * MB,
    uploadsPerHour: 20,
  },
  pro: {
    projects: 100,
    wallsPerProject: 25,
    postersPerProject: 500,
    images: 1000,
    uploadBytes: 25 * MB,
    uploadsPerHour: 100,
  },
};

export const ADMIN_GROUP = 'admin';

/** Shared Cognito groups (chrisbridewell-infrastructure) whose members get Pro in every app. */
export const PRO_GROUPS = ['pro', ADMIN_GROUP];

export const IMAGE_MAX_EDGE_PX = 2400;

export function isPlan(value: unknown): value is Plan {
  return value === 'free' || value === 'pro';
}
