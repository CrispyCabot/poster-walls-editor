import type { FeedbackSettings } from './FeedbackSettings.js';

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (value === undefined || value === '') throw new Error(`${name} is not set`);
  return value;
}

/** FEEDBACK_HOURLY_LIMIT and FEEDBACK_DAILY_LIMIT come from the environment's EnvironmentLimits at deploy. */
export function readFeedbackSettings(env: NodeJS.ProcessEnv = process.env): FeedbackSettings {
  return {
    hourlyLimit: Number(required(env, 'FEEDBACK_HOURLY_LIMIT')),
    dailyLimit: Number(required(env, 'FEEDBACK_DAILY_LIMIT')),
  };
}
