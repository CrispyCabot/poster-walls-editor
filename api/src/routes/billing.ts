import type { Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import type { AuthedEnv } from '../auth.js';
import type { BillingDeps } from '../billing/BillingDeps.js';
import { createCheckoutTransaction } from '../billing/createCheckoutTransaction.js';
import { createPortalUrl } from '../billing/createPortalUrl.js';
import { nextBilling } from '../billing/entitlement.js';
import { parsePaddleEvent } from '../billing/parsePaddleEvent.js';
import { verifyPaddleSignature } from '../billing/verifyPaddleSignature.js';
import { ApiError } from '../errors.js';

export const PADDLE_WEBHOOK_PATH = '/billing/paddle/webhook';

const CheckoutRequestSchema = z.object({ priceId: z.string() });

export function registerBillingRoutes(app: Hono<AuthedEnv>, requireAuth: MiddlewareHandler, deps: BillingDeps): void {
  app.post(PADDLE_WEBHOOK_PATH, async (c) => {
    const { webhookSecret } = await deps.secrets();
    if (webhookSecret === null) throw new ApiError(404, 'not_found', 'Not found');

    const rawBody = await c.req.text();
    if (!verifyPaddleSignature(c.req.header('Paddle-Signature'), rawBody, webhookSecret, deps.now())) {
      throw new ApiError(401, 'unauthorized', 'Invalid signature');
    }

    const event = parsePaddleEvent(JSON.parse(rawBody) as unknown);
    if (event === null) return c.json({ handled: false });

    const { proProductId } = deps.settings;
    if (proProductId === null || !event.productIds.includes(proProductId)) {
      console.warn(JSON.stringify({ msg: 'paddle event for another product', subscriptionId: event.record.subscriptionId }));
      return c.json({ handled: false });
    }
    if (event.userId === null) {
      console.error(JSON.stringify({ msg: 'paddle subscription without userId', subscriptionId: event.record.subscriptionId }));
      return c.json({ handled: false });
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      const current = await deps.db.getBilling(event.userId);
      const next = nextBilling(current, event.record);
      if (next === null) return c.json({ handled: true, changed: false });
      if (await deps.db.putBilling(event.userId, next, current)) {
        console.log(
          JSON.stringify({
            msg: 'billing updated',
            eventType: event.eventType,
            subscriptionId: next.subscriptionId,
            status: next.status,
          }),
        );
        return c.json({ handled: true, changed: true });
      }
    }
    throw new ApiError(409, 'conflict', 'Billing changed during the update');
  });

  app.post('/billing/checkout', requireAuth, async (c) => {
    const { priceId } = CheckoutRequestSchema.parse(await c.req.json());
    if (!deps.settings.priceIds.includes(priceId)) throw new ApiError(400, 'unknown_price', 'That price is not for sale.');
    const { apiKey } = await deps.secrets();
    if (apiKey === null) throw new ApiError(503, 'billing_unavailable', 'Billing is not available right now.');
    try {
      return c.json({ transactionId: await createCheckoutTransaction(deps.settings, apiKey, priceId, c.get('user').sub, deps.fetch) });
    } catch (err) {
      console.error('paddle checkout transaction failed', err);
      throw new ApiError(503, 'billing_unavailable', 'Billing is not available right now.');
    }
  });

  app.post('/billing/portal', requireAuth, async (c) => {
    const user = c.get('user');
    const [billing, { apiKey }] = await Promise.all([deps.db.getBilling(user.sub), deps.secrets()]);
    if (billing === null) throw new ApiError(404, 'no_subscription', 'There is no subscription to manage.');
    if (apiKey === null) throw new ApiError(503, 'billing_unavailable', 'Billing is not available right now.');
    try {
      return c.json({ url: await createPortalUrl(deps.settings, apiKey, billing, deps.fetch) });
    } catch (err) {
      console.error('paddle portal session failed', err);
      throw new ApiError(503, 'billing_unavailable', 'Billing is not available right now.');
    }
  });
}
