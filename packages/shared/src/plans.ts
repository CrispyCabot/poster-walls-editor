import type { PlanLimits } from './PlanLimits.js';

export type Plan = 'free' | 'pro';

const MB = 1024 * 1024;

export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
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

export const IMAGE_MAX_EDGE_PX = 2400;
