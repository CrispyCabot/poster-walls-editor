import type { FetchLike } from '../mcp/oauth.js';
import type { BillingRecord } from './BillingRecord.js';
import { paddleApiBase } from './paddleConfig.js';
import type { PaddleSettings } from './PaddleSettings.js';

/** A fresh Paddle customer portal session; its links stop working after a while, so it is never stored. */
export async function createPortalUrl(
  settings: PaddleSettings,
  apiKey: string,
  billing: BillingRecord,
  fetchImpl: FetchLike,
): Promise<string> {
  const res = await fetchImpl(
    `${paddleApiBase(settings)}/customers/${encodeURIComponent(billing.customerId)}/portal-sessions`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription_ids: [billing.subscriptionId] }),
    },
  );
  if (!res.ok) throw new Error(`Paddle portal session failed with ${res.status}`);
  const body = (await res.json()) as { data?: { urls?: { general?: { overview?: unknown } } } };
  const url = body.data?.urls?.general?.overview;
  if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('Paddle portal session had no URL');
  return url;
}
