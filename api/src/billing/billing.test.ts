import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type { AuthedUser } from '../auth.js';
import { resolveAccount } from '../limits/accountFor.js';
import type { BillingDb } from './BillingDb.js';
import type { BillingRecord } from './BillingRecord.js';
import { grantsPro, nextBilling } from './entitlement.js';
import { parsePaddleEvent } from './parsePaddleEvent.js';
import { verifyPaddleSignature } from './verifyPaddleSignature.js';

const SECRET = 'pdl_ntfset_test_secret';
const PRODUCT = 'pro_01pwepro';
const NOW = new Date('2026-12-10T15:00:00Z');
const NOW_TS = Math.floor(NOW.getTime() / 1000);

function sign(body: string, ts = NOW_TS, secret = SECRET): string {
  return `ts=${ts};h1=${createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex')}`;
}

function subscriptionEvent(overrides: {
  type?: string;
  status?: string;
  occurredAt?: string;
  subscriptionId?: string;
  userId?: string | null;
  productId?: string;
  scheduledCancel?: boolean;
} = {}) {
  return {
    event_id: 'evt_01',
    event_type: overrides.type ?? 'subscription.created',
    occurred_at: overrides.occurredAt ?? '2026-12-10T14:59:00.000000Z',
    notification_id: 'ntf_01',
    data: {
      id: overrides.subscriptionId ?? 'sub_01',
      status: overrides.status ?? 'active',
      customer_id: 'ctm_01',
      custom_data: overrides.userId === null ? null : { userId: overrides.userId ?? 'user-1' },
      items: [{ price: { id: 'pri_01', product_id: overrides.productId ?? PRODUCT }, quantity: 1 }],
      billing_cycle: { interval: 'month', frequency: 1 },
      current_billing_period: { starts_at: '2026-12-10T14:59:00Z', ends_at: '2027-01-10T14:59:00Z' },
      scheduled_change: overrides.scheduledCancel
        ? { action: 'cancel', effective_at: '2027-01-10T14:59:00Z', resume_at: null }
        : null,
    },
  };
}

function record(overrides: Partial<BillingRecord> = {}): BillingRecord {
  return {
    provider: 'paddle',
    subscriptionId: 'sub_01',
    customerId: 'ctm_01',
    status: 'active',
    interval: 'month',
    currentPeriodEnd: '2027-01-10T14:59:00Z',
    cancelAtPeriodEnd: false,
    occurredAt: '2026-12-10T14:59:00Z',
    ...overrides,
  };
}

function memoryBillingDb() {
  const rows = new Map<string, BillingRecord>();
  const db: BillingDb = {
    getBilling: async (sub) => rows.get(sub) ?? null,
    putBilling: async (sub, next, previous) => {
      const current = rows.get(sub) ?? null;
      if (current?.occurredAt !== previous?.occurredAt) return false;
      rows.set(sub, next);
      return true;
    },
  };
  return { db, rows };
}

const user: AuthedUser = { sub: 'user-1', username: 'user-1', groups: [] };

function billingApp(options: { webhookSecret?: string | null; apiKey?: string | null; fetch?: typeof fetch } = {}) {
  const { db, rows } = memoryBillingDb();
  const deletions: string[] = [];
  const app = createApp({
    verify: async () => user,
    requestAccountDeletion: async (sub) => {
      deletions.push(sub);
      return { deleted: true, purged: [], failed: [] };
    },
    billing: {
      db,
      secrets: async () => ({
        apiKey: options.apiKey === undefined ? 'pdl_sdbx_apikey' : options.apiKey,
        webhookSecret: options.webhookSecret === undefined ? SECRET : options.webhookSecret,
      }),
      settings: { environment: 'sandbox', proProductId: PRODUCT, priceIds: [], checkoutUrl: 'https://example.test/checkout' },
      now: () => NOW,
      ...(options.fetch ? { fetch: options.fetch } : {}),
    },
  });
  const deliver = (payload: unknown, signature?: string) => {
    const body = JSON.stringify(payload);
    return app.request('/billing/paddle/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Paddle-Signature': signature ?? sign(body) },
      body,
    });
  };
  return { app, rows, deliver, deletions };
}

describe('verifyPaddleSignature', () => {
  const body = '{"event_type":"subscription.created"}';

  it('accepts a signature made with the secret', () => {
    expect(verifyPaddleSignature(sign(body), body, SECRET, NOW)).toBe(true);
  });

  it('accepts any of several h1 values during secret rotation', () => {
    const header = `${sign(body, NOW_TS, 'old_secret')};${sign(body).split(';')[1]}`;
    expect(verifyPaddleSignature(header, body, SECRET, NOW)).toBe(true);
  });

  it('rejects a changed body, a wrong secret and a missing header', () => {
    expect(verifyPaddleSignature(sign(body), `${body} `, SECRET, NOW)).toBe(false);
    expect(verifyPaddleSignature(sign(body, NOW_TS, 'other'), body, SECRET, NOW)).toBe(false);
    expect(verifyPaddleSignature(undefined, body, SECRET, NOW)).toBe(false);
    expect(verifyPaddleSignature(sign(body), body, '', NOW)).toBe(false);
  });

  it('rejects malformed headers', () => {
    expect(verifyPaddleSignature('h1=abc', body, SECRET, NOW)).toBe(false);
    expect(verifyPaddleSignature(`ts=${NOW_TS}`, body, SECRET, NOW)).toBe(false);
    expect(verifyPaddleSignature(`ts=${NOW_TS};h1=not-hex`, body, SECRET, NOW)).toBe(false);
    expect(verifyPaddleSignature(`ts=abc;h1=00`, body, SECRET, NOW)).toBe(false);
  });

  it('rejects signatures older or newer than five minutes', () => {
    expect(verifyPaddleSignature(sign(body, NOW_TS - 301), body, SECRET, NOW)).toBe(false);
    expect(verifyPaddleSignature(sign(body, NOW_TS + 301), body, SECRET, NOW)).toBe(false);
    expect(verifyPaddleSignature(sign(body, NOW_TS - 299), body, SECRET, NOW)).toBe(true);
  });
});

describe('parsePaddleEvent', () => {
  it('reads the subscription into a billing record', () => {
    const event = parsePaddleEvent(subscriptionEvent({ scheduledCancel: true }));
    expect(event).toEqual({
      eventType: 'subscription.created',
      userId: 'user-1',
      productIds: [PRODUCT],
      record: record({ cancelAtPeriodEnd: true, occurredAt: '2026-12-10T14:59:00.000000Z' }),
    });
  });

  it('ignores events that are not about subscriptions', () => {
    expect(parsePaddleEvent({ event_type: 'transaction.completed', data: {} })).toBeNull();
    expect(parsePaddleEvent(null)).toBeNull();
  });

  it('leaves userId null when checkout sent no custom data', () => {
    expect(parsePaddleEvent(subscriptionEvent({ userId: null }))?.userId).toBeNull();
  });
});

describe('entitlement', () => {
  it('grants Pro while active, trialing or past due', () => {
    for (const status of ['active', 'trialing', 'past_due']) expect(grantsPro(record({ status }))).toBe(true);
    for (const status of ['canceled', 'paused']) expect(grantsPro(record({ status }))).toBe(false);
    expect(grantsPro(null)).toBe(false);
  });

  it('applies newer events and drops stale ones for the same subscription', () => {
    const current = record();
    const canceled = record({ status: 'canceled', occurredAt: '2026-12-11T00:00:00Z' });
    expect(nextBilling(null, current)).toBe(current);
    expect(nextBilling(current, canceled)).toBe(canceled);
    expect(nextBilling(canceled, current)).toBeNull();
    expect(nextBilling(current, current)).toBeNull();
  });

  it('keeps a live subscription when another one ends', () => {
    const live = record({ subscriptionId: 'sub_new' });
    const oldCanceled = record({ subscriptionId: 'sub_old', status: 'canceled', occurredAt: '2026-12-12T00:00:00Z' });
    expect(nextBilling(live, oldCanceled)).toBeNull();
    expect(nextBilling(oldCanceled, live)).toBe(live);
  });

  it('makes billing Pro but leaves shared groups and manual overrides in charge', () => {
    expect(resolveAccount(user, { billing: record() }).plan).toBe('pro');
    expect(resolveAccount(user, { billing: record({ status: 'canceled' }) }).plan).toBe('free');
    expect(resolveAccount({ ...user, groups: ['pro'] }, { billing: record({ status: 'canceled' }) }).plan).toBe('pro');
    expect(resolveAccount(user, { plan: 'pro', billing: record({ status: 'canceled' }) }).plan).toBe('pro');
    expect(resolveAccount(user, { billing: { provider: 'other' } }).billing).toBeUndefined();
    expect(resolveAccount(user, { billing: record({ cancelAtPeriodEnd: true }) }).billing).toEqual({
      status: 'active',
      interval: 'month',
      currentPeriodEnd: '2027-01-10T14:59:00Z',
      cancelAtPeriodEnd: true,
    });
  });
});

describe('POST /billing/paddle/webhook', () => {
  it('stores the subscription for the user named in custom data', async () => {
    const { deliver, rows } = billingApp();
    const res = await deliver(subscriptionEvent());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ handled: true, changed: true });
    expect(rows.get('user-1')?.status).toBe('active');
  });

  it('moves the user back to free when the subscription is canceled', async () => {
    const { deliver, rows } = billingApp();
    await deliver(subscriptionEvent());
    await deliver(subscriptionEvent({ type: 'subscription.canceled', status: 'canceled', occurredAt: '2026-12-11T00:00:00Z' }));
    expect(grantsPro(rows.get('user-1'))).toBe(false);
  });

  it('ignores an update that arrives after a newer one', async () => {
    const { deliver, rows } = billingApp();
    await deliver(subscriptionEvent({ status: 'canceled', occurredAt: '2026-12-11T00:00:00Z' }));
    const res = await deliver(subscriptionEvent({ type: 'subscription.updated', status: 'active' }));
    expect(await res.json()).toEqual({ handled: true, changed: false });
    expect(rows.get('user-1')?.status).toBe('canceled');
  });

  it('rejects a bad signature without touching billing', async () => {
    const { deliver, rows } = billingApp();
    const res = await deliver(subscriptionEvent(), sign('{}'));
    expect(res.status).toBe(401);
    expect(rows.size).toBe(0);
  });

  it('is not found while no webhook secret is configured', async () => {
    const { deliver } = billingApp({ webhookSecret: null });
    expect((await deliver(subscriptionEvent())).status).toBe(404);
  });

  it('skips other products, missing users and other event types', async () => {
    const { deliver, rows } = billingApp();
    for (const payload of [
      subscriptionEvent({ productId: 'pro_other_app' }),
      subscriptionEvent({ userId: null }),
      { event_type: 'transaction.completed', occurred_at: '2026-12-10T14:59:00Z', data: {} },
    ]) {
      const res = await deliver(payload);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ handled: false });
    }
    expect(rows.size).toBe(0);
  });
});

describe('POST /billing/portal', () => {
  const auth = { Authorization: 'Bearer t' };

  it('returns a fresh customer portal link for the subscription', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fakeFetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Response.json({ data: { urls: { general: { overview: 'https://customer-portal.paddle.com/cpl_01' } } } });
    }) as typeof fetch;
    const { app, deliver } = billingApp({ fetch: fakeFetch });
    await deliver(subscriptionEvent());

    const res = await app.request('/billing/portal', { method: 'POST', headers: auth });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: 'https://customer-portal.paddle.com/cpl_01' });
    expect(calls[0]?.url).toBe('https://sandbox-api.paddle.com/customers/ctm_01/portal-sessions');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ subscription_ids: ['sub_01'] });
    expect((calls[0]?.init.headers as Record<string, string>).Authorization).toBe('Bearer pdl_sdbx_apikey');
  });

  it('is 404 without a subscription and 503 when Paddle fails', async () => {
    const failing = (async () => new Response('nope', { status: 500 })) as typeof fetch;
    const { app, deliver } = billingApp({ fetch: failing });
    expect((await app.request('/billing/portal', { method: 'POST', headers: auth })).status).toBe(404);
    await deliver(subscriptionEvent());
    expect((await app.request('/billing/portal', { method: 'POST', headers: auth })).status).toBe(503);
  });

  it('needs a signed-in user', async () => {
    const { app } = billingApp();
    expect((await app.request('/billing/portal', { method: 'POST' })).status).toBe(401);
  });
});

describe('DELETE /account with a subscription', () => {
  const auth = { Authorization: 'Bearer t' };

  function recordingFetch(status = 200) {
    const calls: { url: string; body: unknown }[] = [];
    const impl = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return Response.json({ data: {} }, { status });
    }) as typeof fetch;
    return { calls, impl };
  }

  it('cancels a live subscription at once, then deletes the account', async () => {
    const paddle = recordingFetch();
    const { app, deliver, deletions } = billingApp({ fetch: paddle.impl });
    await deliver(subscriptionEvent());
    const res = await app.request('/account', { method: 'DELETE', headers: auth });
    expect(res.status).toBe(204);
    expect(paddle.calls).toEqual([
      { url: 'https://sandbox-api.paddle.com/subscriptions/sub_01/cancel', body: { effective_from: 'immediately' } },
    ]);
    expect(deletions).toEqual(['user-1']);
  });

  it('keeps the account when Paddle will not cancel', async () => {
    const paddle = recordingFetch(500);
    const { app, deliver, deletions } = billingApp({ fetch: paddle.impl });
    await deliver(subscriptionEvent());
    expect((await app.request('/account', { method: 'DELETE', headers: auth })).status).toBe(503);
    expect(deletions).toEqual([]);
  });

  it('keeps the account while a live subscription cannot be reached without an API key', async () => {
    const { app, deliver, deletions } = billingApp({ apiKey: null });
    await deliver(subscriptionEvent());
    expect((await app.request('/account', { method: 'DELETE', headers: auth })).status).toBe(503);
    expect(deletions).toEqual([]);
  });

  it('skips Paddle when there is nothing left to cancel', async () => {
    const paddle = recordingFetch();
    const { app, deliver, deletions } = billingApp({ fetch: paddle.impl });
    await deliver(subscriptionEvent({ status: 'canceled' }));
    expect((await app.request('/account', { method: 'DELETE', headers: auth })).status).toBe(204);
    expect((await billingApp({ fetch: paddle.impl }).app.request('/account', { method: 'DELETE', headers: auth })).status).toBe(204);
    expect(paddle.calls).toEqual([]);
    expect(deletions).toEqual(['user-1']);
  });
});
