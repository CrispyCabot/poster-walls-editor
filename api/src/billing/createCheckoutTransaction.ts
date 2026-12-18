import type { FetchLike } from '../mcp/oauth.js';
import { paddleApiBase } from './paddleConfig.js';
import type { PaddleSettings } from './PaddleSettings.js';

/** A draft transaction carrying this app's checkout URL, which Paddle.js then opens by id. */
export async function createCheckoutTransaction(
  settings: PaddleSettings,
  apiKey: string,
  priceId: string,
  userId: string,
  fetchImpl: FetchLike,
): Promise<string> {
  const res = await fetchImpl(`${paddleApiBase(settings)}/transactions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ price_id: priceId, quantity: 1 }],
      custom_data: { userId },
      checkout: { url: settings.checkoutUrl },
    }),
  });
  if (!res.ok) throw new Error(`Paddle transaction failed with ${res.status}: ${await res.text()}`);
  const body = (await res.json()) as { data: { id: string } };
  return body.data.id;
}
