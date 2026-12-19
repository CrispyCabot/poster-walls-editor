import type { Context } from 'hono';
import type { FeedbackDb } from './FeedbackDb.js';
import type { FeedbackSettings } from './FeedbackSettings.js';
import type { SendFeedbackEmail } from './SendFeedbackEmail.js';

export interface FeedbackDeps {
  db: FeedbackDb;
  send: SendFeedbackEmail;
  /** The caller's IP address, from API Gateway's request context in Lambda. */
  clientAddress: (c: Context) => string;
  /** Read per request, so tests that never call the route need no environment. */
  settings: () => FeedbackSettings;
  now: () => Date;
}
