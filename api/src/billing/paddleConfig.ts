import { GetParametersCommand, SSMClient } from '@aws-sdk/client-ssm';
import type { PaddleSecrets } from './PaddleSecrets.js';
import type { PaddleSettings } from './PaddleSettings.js';

export const SECRETS_CACHE_MS = 5 * 60 * 1000;

export function paddleSettings(env: NodeJS.ProcessEnv = process.env): PaddleSettings {
  const product = env.PADDLE_PRO_PRODUCT_ID?.trim();
  return {
    environment: env.PADDLE_ENVIRONMENT === 'production' ? 'production' : 'sandbox',
    proProductId: product === undefined || product === '' ? null : product,
    priceIds: [env.PADDLE_PRICE_MONTHLY, env.PADDLE_PRICE_YEARLY].filter((id): id is string => id !== undefined && id !== ''),
    checkoutUrl: `${env.WEB_ORIGIN}/checkout`,
  };
}

export function paddleApiBase(settings: PaddleSettings): string {
  return settings.environment === 'production' ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com';
}

/** SecureString parameters written by the deploy workflow from GitHub secrets; a missing one leaves billing off. */
export function ssmPaddleSecrets(): () => Promise<PaddleSecrets> {
  let client: SSMClient | undefined;
  let cached: { value: PaddleSecrets; at: number } | undefined;

  return async () => {
    if (cached !== undefined && Date.now() - cached.at < SECRETS_CACHE_MS) return cached.value;
    const apiKeyName = process.env.PADDLE_API_KEY_PARAMETER ?? '';
    const webhookName = process.env.PADDLE_WEBHOOK_SECRET_PARAMETER ?? '';
    const names = [apiKeyName, webhookName].filter((n) => n !== '');
    if (names.length === 0) return { apiKey: null, webhookSecret: null };

    client ??= new SSMClient({});
    const result = await client.send(new GetParametersCommand({ Names: names, WithDecryption: true }));
    const valueOf = (name: string) => result.Parameters?.find((p) => p.Name === name)?.Value || null;
    const value = { apiKey: valueOf(apiKeyName), webhookSecret: valueOf(webhookName) };
    cached = { value, at: Date.now() };
    return value;
  };
}
