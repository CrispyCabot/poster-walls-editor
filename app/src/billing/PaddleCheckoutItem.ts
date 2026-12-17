import type { PaddleBillingCycle } from './PaddleBillingCycle.js';
import type { PaddleCheckoutProduct } from './PaddleCheckoutProduct.js';

export interface PaddleCheckoutItem {
  price_id: string;
  price_name: string | null;
  product: PaddleCheckoutProduct;
  billing_cycle: PaddleBillingCycle | null;
}
