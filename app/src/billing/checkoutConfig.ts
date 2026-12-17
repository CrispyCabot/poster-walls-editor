import { isNativeApp } from '../platform.js';
import type { PaddleCheckoutConfig } from './PaddleCheckoutConfig.js';

type Env = Record<string, string | undefined>;

/**
 * Null unless VITE_PADDLE_CHECKOUT is "true" and every value is present, so a half-configured build shows no checkout.
 * Always null in the Android app: Google Play only allows selling Pro there through Play Billing.
 */
export function paddleCheckoutConfig(env: Env = import.meta.env as Env): PaddleCheckoutConfig | null {
  if (isNativeApp) return null;
  const clientToken = env.VITE_PADDLE_CLIENT_TOKEN ?? '';
  const monthlyPriceId = env.VITE_PADDLE_PRICE_MONTHLY ?? '';
  const yearlyPriceId = env.VITE_PADDLE_PRICE_YEARLY ?? '';
  if (env.VITE_PADDLE_CHECKOUT !== 'true' || clientToken === '' || monthlyPriceId === '' || yearlyPriceId === '') {
    return null;
  }
  return {
    environment: env.VITE_PADDLE_ENVIRONMENT === 'production' ? 'production' : 'sandbox',
    clientToken,
    monthlyPriceId,
    yearlyPriceId,
  };
}
