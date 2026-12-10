import type { PaddleEvent } from './PaddleEvent.js';

/** The parts of Paddle.js v2 this app uses. */
export interface PaddleJs {
  Environment: { set(environment: 'sandbox'): void };
  Initialize(options: { token: string; eventCallback?: (event: PaddleEvent) => void }): void;
  Checkout: {
    open(options: {
      items: { priceId: string; quantity: number }[];
      customData?: Record<string, string>;
      settings?: { displayMode?: 'overlay'; theme?: 'light' | 'dark'; allowLogout?: boolean };
    }): void;
  };
}
