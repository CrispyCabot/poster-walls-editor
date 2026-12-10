import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client.js';
import { queryKeys } from '../api/queries.js';
import { useAuth } from '../auth/AuthProvider.js';
import { loadPaddle, onPaddleEvent } from './loadPaddle.js';
import type { PaddleCheckoutConfig } from './PaddleCheckoutConfig.js';

const REFRESH_EVERY_MS = 3000;
const REFRESH_TRIES = 10;

type State = 'idle' | 'opening' | 'confirming' | 'failed';

export function ProCheckout({ config }: { config: PaddleCheckoutConfig }) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>('idle');

  useEffect(
    () =>
      onPaddleEvent((event) => {
        if (event.name === 'checkout.completed') setState('confirming');
      }),
    [],
  );

  // Pro arrives by webhook a few seconds after Paddle reports the payment.
  useEffect(() => {
    if (state !== 'confirming') return;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      void queryClient.invalidateQueries({ queryKey: queryKeys.account });
      if (tries >= REFRESH_TRIES) window.clearInterval(timer);
    }, REFRESH_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [state, queryClient]);

  async function open(priceId: string) {
    if (accessToken === null) return;
    setState('opening');
    try {
      const [paddle, me] = await Promise.all([
        loadPaddle(config),
        apiFetch<{ sub: string }>('/me', accessToken),
      ]);
      paddle.Checkout.open({
        items: [{ priceId, quantity: 1 }],
        customData: { userId: me.sub },
        settings: { displayMode: 'overlay' },
      });
      setState('idle');
    } catch {
      setState('failed');
    }
  }

  if (state === 'confirming') {
    return <p className="notice">Thanks! Your account switches to Pro in a few seconds.</p>;
  }

  return (
    <div>
      <p>Pro gives you 100 projects, 25 walls per project, 500 posters per project and 1,000 of your own images.</p>
      <p>
        <button type="button" className="btn--primary" disabled={state === 'opening'} onClick={() => void open(config.monthlyPriceId)}>
          Go Pro for $4 a month
        </button>{' '}
        <button type="button" disabled={state === 'opening'} onClick={() => void open(config.yearlyPriceId)}>
          Or $36 a year
        </button>
      </p>
      {state === 'failed' && <p className="muted">Checkout couldn't open. Try again in a moment.</p>}
      <p className="muted">Prices in US dollars. Sales tax or VAT is added at checkout where it applies.</p>
    </div>
  );
}
