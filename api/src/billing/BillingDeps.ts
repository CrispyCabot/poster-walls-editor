import type { FetchLike } from '../mcp/oauth.js';
import type { BillingDb } from './BillingDb.js';
import type { PaddleSecrets } from './PaddleSecrets.js';
import type { PaddleSettings } from './PaddleSettings.js';

export interface BillingDeps {
  db: BillingDb;
  secrets: () => Promise<PaddleSecrets>;
  settings: PaddleSettings;
  fetch: FetchLike;
  now: () => Date;
}
