import type { PaddleCheckoutItem } from './PaddleCheckoutItem.js';
import type { PaddleTotals } from './PaddleTotals.js';

/** The checkout state Paddle.js sends with its checkout events, in the transaction's currency. */
export interface PaddleCheckoutData {
  currency_code: string;
  items: PaddleCheckoutItem[];
  totals: PaddleTotals;
  recurring_totals: PaddleTotals | null;
}
