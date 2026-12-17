import { INLINE_CHECKOUT_SETTINGS } from './inlineCheckoutSettings.js';
import type { PaddleCheckoutConfig } from './PaddleCheckoutConfig.js';
import type { PaddleEvent } from './PaddleEvent.js';
import type { PaddleJs } from './PaddleJs.js';

const SCRIPT_URL = 'https://cdn.paddle.com/paddle/v2/paddle.js';

const listeners = new Set<(event: PaddleEvent) => void>();
let loading: Promise<PaddleJs> | null = null;

export function onPaddleEvent(listener: (event: PaddleEvent) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Paddle.js also opens checkout by itself when the URL carries `_ptxn`, which is how Paddle's emailed links land. */
export function loadPaddle(config: PaddleCheckoutConfig): Promise<PaddleJs> {
  loading ??= new Promise<PaddleJs>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      const paddle = (window as unknown as { Paddle?: PaddleJs }).Paddle;
      if (paddle === undefined) {
        reject(new Error('Paddle.js did not load'));
        return;
      }
      if (config.environment === 'sandbox') paddle.Environment.set('sandbox');
      paddle.Initialize({
        token: config.clientToken,
        checkout: { settings: INLINE_CHECKOUT_SETTINGS },
        eventCallback: (event) => listeners.forEach((listener) => listener(event)),
      });
      resolve(paddle);
    };
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('Paddle.js did not load'));
    };
    document.head.appendChild(script);
  });
  return loading;
}
