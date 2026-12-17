import type { PaddleCheckoutData } from './PaddleCheckoutData.js';

export interface PaddleEvent {
  name?: string;
  data?: PaddleCheckoutData;
}
