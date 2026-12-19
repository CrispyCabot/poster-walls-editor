import { FeedbackRequestSchema } from '@pwe/shared';
import type { Hono, MiddlewareHandler } from 'hono';
import { createHash } from 'node:crypto';
import type { AuthedEnv } from '../auth.js';
import { ApiError } from '../errors.js';
import type { FeedbackDeps } from '../feedback/FeedbackDeps.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function registerFeedbackRoutes(app: Hono<AuthedEnv>, optionalAuth: MiddlewareHandler, deps: FeedbackDeps): void {
  app.post('/feedback', optionalAuth, async (c) => {
    const request = FeedbackRequestSchema.parse(await c.req.json());
    const { hourlyLimit, dailyLimit } = deps.settings();
    const now = deps.now();
    const addressHash = createHash('sha256').update(deps.clientAddress(c)).digest('hex');

    if ((await deps.db.countAddressSince(addressHash, new Date(now.getTime() - HOUR_MS))) >= hourlyLimit) {
      throw new ApiError(429, 'rate_limited', `That is ${hourlyLimit} messages in the last hour. Try again later.`);
    }
    if ((await deps.db.countAllSince(new Date(now.getTime() - DAY_MS))) >= dailyLimit) {
      throw new ApiError(429, 'rate_limited', 'Too many messages have been sent today. Try again tomorrow.');
    }

    await deps.db.record(addressHash, now);
    await deps.send(request, c.get('user'));
    return c.body(null, 204);
  });
}
