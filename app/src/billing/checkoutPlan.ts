import type { PaddleCheckoutConfig } from './PaddleCheckoutConfig.js';

export type CheckoutPlan = 'monthly' | 'yearly';

/** Reads `?plan=`; links without one start on monthly. */
export function checkoutPlan(value: string | null): CheckoutPlan {
  return value === 'yearly' ? 'yearly' : 'monthly';
}

export function priceIdFor(config: PaddleCheckoutConfig, plan: CheckoutPlan): string {
  return plan === 'yearly' ? config.yearlyPriceId : config.monthlyPriceId;
}
