import type { PaddleCheckoutItemInput } from './PaddleCheckoutItemInput.js';
import type { PaddleCheckoutSettings } from './PaddleCheckoutSettings.js';
import type { PaddleEvent } from './PaddleEvent.js';

/** The parts of Paddle.js v2 this app uses. */
export interface PaddleJs {
  Environment: { set(environment: 'sandbox'): void };
  Initialize(options: {
    token: string;
    checkout: { settings: PaddleCheckoutSettings };
    eventCallback: (event: PaddleEvent) => void;
  }): void;
  Checkout: {
    open(options: { items: PaddleCheckoutItemInput[]; customData: Record<string, string> }): void;
    updateCheckout(options: { items: PaddleCheckoutItemInput[] }): void;
    close(): void;
  };
}
