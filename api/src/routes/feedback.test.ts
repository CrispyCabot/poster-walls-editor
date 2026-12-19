import type { FeedbackRequest } from '@pwe/shared';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type { AuthedUser } from '../auth.js';

const NOW = new Date('2026-12-18T20:00:00.000Z');

function build(options: { addressCount?: number; allCount?: number } = {}) {
  const sent: { request: FeedbackRequest; user: AuthedUser | undefined }[] = [];
  const recorded: string[] = [];
  const app = createApp({
    verify: async () => ({ sub: 'user-1', username: 'user-1', groups: [] }),
    feedback: {
      db: {
        countAddressSince: async () => options.addressCount ?? 0,
        countAllSince: async () => options.allCount ?? 0,
        record: async (addressHash) => {
          recorded.push(addressHash);
        },
      },
      send: async (request, user) => {
        sent.push({ request, user });
      },
      clientAddress: () => '203.0.113.7',
      settings: () => ({ hourlyLimit: 5, dailyLimit: 100 }),
      now: () => NOW,
    },
  });
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    app.request('/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { post, sent, recorded };
}

describe('POST /feedback', () => {
  it('sends a signed-out message and records a hash of the address, never the address', async () => {
    const { post, sent, recorded } = build();
    const res = await post({ email: 'fan@example.test', message: '  Love the snapping  ' });
    expect(res.status).toBe(204);
    expect(sent).toEqual([{ request: { email: 'fan@example.test', message: 'Love the snapping' }, user: undefined }]);
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it('names the account when signed in', async () => {
    const { post, sent } = build();
    await post({ email: 'fan@example.test', message: 'Hi' }, { Authorization: 'Bearer token' });
    expect(sent[0]?.user?.sub).toBe('user-1');
  });

  it('refuses an invalid email or an empty message', async () => {
    const { post, sent } = build();
    expect((await post({ email: 'not-an-email', message: 'Hi' })).status).toBe(400);
    expect((await post({ email: 'fan@example.test', message: '   ' })).status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it('stops at the hourly limit for one address and the daily limit for the app', async () => {
    const hourly = build({ addressCount: 5 });
    expect((await hourly.post({ email: 'fan@example.test', message: 'Hi' })).status).toBe(429);
    const daily = build({ allCount: 100 });
    expect((await daily.post({ email: 'fan@example.test', message: 'Hi' })).status).toBe(429);
    expect([...hourly.sent, ...daily.sent]).toHaveLength(0);
  });
});
