import type { FetchLike } from '../mcp/oauth.js';
import type { BillingRecord } from './BillingRecord.js';
import { paddleApiBase } from './paddleConfig.js';
import type { PaddleSettings } from './PaddleSettings.js';

/** Stops future charges at once; used before an account is deleted. */
export async function cancelSubscription(
  settings: PaddleSettings,
  apiKey: string,
  billing: BillingRecord,
  fetchImpl: FetchLike,
): Promise<void> {
  const res = await fetchImpl(
    `${paddleApiBase(settings)}/subscriptions/${encodeURIComponent(billing.subscriptionId)}/cancel`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ effective_from: 'immediately' }),
    },
  );
  if (!res.ok) throw new Error(`Paddle cancel failed with ${res.status}`);
}
