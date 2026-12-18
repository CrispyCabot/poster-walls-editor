export interface AppConfig {
  apiUrl: string;
  userPoolId: string;
  userPoolClientId: string;
  /** Poster images share the SPA's CloudFront distribution, under /i/. */
  imageBaseUrl: string;
}

function required(name: string, value: string | undefined): string {
  if (value === undefined || value === '') {
    throw new Error(
      `Missing ${name}. It is injected at build time from CloudFormation outputs; ` +
        `for local dev copy app/.env.example to app/.env.local and fill it in.`,
    );
  }
  return value;
}

export function apiUrl(): string {
  return required('VITE_API_URL', import.meta.env.VITE_API_URL).replace(/\/$/, '');
}

export function loadConfig(origin: string): AppConfig {
  const env = import.meta.env;
  return {
    apiUrl: apiUrl(),
    userPoolId: required('VITE_USER_POOL_ID', env.VITE_USER_POOL_ID),
    userPoolClientId: required('VITE_USER_POOL_CLIENT_ID', env.VITE_USER_POOL_CLIENT_ID),
    // Images are served by CloudFront. Locally there is no such route, so the
    // dev env points this at the deployed distribution instead of the origin.
    imageBaseUrl: (env.VITE_IMAGE_BASE_URL ?? origin).replace(/\/$/, ''),
  };
}

let cached: AppConfig | null = null;

/**
 * Resolved lazily. A module-level `loadConfig(window.location.origin)` would
 * run on import and blow up under vitest's node environment, where `window`
 * does not exist — importing a module always evaluates it, even when the test
 * only names one export.
 */
export function getConfig(): AppConfig {
  cached ??= loadConfig(window.location.origin);
  return cached;
}
