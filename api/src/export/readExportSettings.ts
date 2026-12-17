import type { ExportSettings } from './ExportSettings.js';

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (value === undefined || value === '') throw new Error(`${name} is not set`);
  return value;
}

/** EXPORT_MAX_PROJECTS and EXPORT_MAX_BYTES come from the environment's EnvironmentLimits at deploy. */
export function readExportSettings(env: NodeJS.ProcessEnv = process.env): ExportSettings {
  return {
    maxProjects: Number(required(env, 'EXPORT_MAX_PROJECTS')),
    maxBytes: Number(required(env, 'EXPORT_MAX_BYTES')),
    imageBaseUrl: required(env, 'IMAGE_BASE_URL').replace(/\/$/, ''),
  };
}
