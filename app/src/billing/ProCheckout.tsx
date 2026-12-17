import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { apiFetch } from '../api/client.js';
import { queryKeys, useAccount } from '../api/queries.js';
import { useAuth } from '../auth/AuthProvider.js';
import { CheckoutSummary } from './CheckoutSummary.js';
import { priceIdFor, type CheckoutPlan } from './checkoutPlan.js';
import { CHECKOUT_FRAME_CLASS } from './inlineCheckoutSettings.js';
import { loadPaddle } from './loadPaddle.js';
import type { PaddleCheckoutConfig } from './PaddleCheckoutConfig.js';
import type { PaddleJs } from './PaddleJs.js';
import { useCheckoutEvents } from './useCheckoutEvents.js';

const REFRESH_EVERY_MS = 3000;
const REFRESH_TRIES = 10;

export function ProCheckout({
  config,
  plan,
  onPlanChange,
}: {
  config: PaddleCheckoutConfig;
  plan: CheckoutPlan;
  onPlanChange: (plan: CheckoutPlan) => void;
}) {
  const { accessToken } = useAuth();
  const account = useAccount();
  const queryClient = useQueryClient();
  const { data, completed } = useCheckoutEvents();
  const [paddle, setPaddle] = useState<PaddleJs | null>(null);
  const [failed, setFailed] = useState(false);
  const priceId = priceIdFor(config, plan);
  const shownPriceId = useRef(priceId);
  // Read by the open effect, so a token refresh or plan switch doesn't reopen a checkout being filled in.
  const latest = useRef({ accessToken, priceId });
  latest.current = { accessToken, priceId };
  const alreadyPro = account.data?.plan === 'pro';
  const free = account.data?.plan === 'free';

  useEffect(() => {
    const token = latest.current.accessToken;
    if (!free || token === null) return;
    let active = true;
    let opened: PaddleJs | null = null;
    Promise.all([loadPaddle(config), apiFetch<{ sub: string }>('/me', token)]).then(
      ([loaded, me]) => {
        if (!active) return;
        shownPriceId.current = latest.current.priceId;
        loaded.Checkout.open({
          items: [{ priceId: shownPriceId.current, quantity: 1 }],
          customData: { userId: me.sub },
        });
        opened = loaded;
        setPaddle(loaded);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
      opened?.Checkout.close();
    };
  }, [config, free]);

  useEffect(() => {
    if (paddle === null || priceId === shownPriceId.current) return;
    shownPriceId.current = priceId;
    paddle.Checkout.updateCheckout({ items: [{ priceId, quantity: 1 }] });
  }, [paddle, priceId]);

  // Pro arrives by webhook a few seconds after Paddle reports the payment.
  useEffect(() => {
    if (!completed) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      void queryClient.invalidateQueries({ queryKey: queryKeys.account });
      if (tries >= REFRESH_TRIES) window.clearInterval(timer);
    }, REFRESH_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [completed, queryClient]);

  if (completed) {
    return (
      <p className="notice">
        {alreadyPro ? (
          <>
            You're on Pro. <Link to="/projects">Back to your projects</Link>.
          </>
        ) : (
          'Thanks! Your account switches to Pro in a few seconds.'
        )}
      </p>
    );
  }

  if (account.data === undefined) {
    return <p className="muted">{account.error ? 'Could not load your plan.' : 'Loading…'}</p>;
  }

  if (alreadyPro) {
    return (
      <p className="notice">
        You already have Pro. <Link to="/account">Go to your account</Link> to manage billing.
      </p>
    );
  }

  return (
    <>
      <div className="checkout__plans" role="group" aria-label="Billing period">
        <button type="button" className="btn--tab" aria-pressed={plan === 'monthly'} onClick={() => onPlanChange('monthly')}>
          Monthly, $4
        </button>
        <button type="button" className="btn--tab" aria-pressed={plan === 'yearly'} onClick={() => onPlanChange('yearly')}>
          Yearly, $36 <span className="tag">3 months free</span>
        </button>
      </div>
      {failed && <p className="notice notice--alert">Checkout couldn't load. Refresh the page to try again.</p>}
      <div className="checkout">
        <CheckoutSummary data={data} />
        <div className={CHECKOUT_FRAME_CLASS} />
      </div>
    </>
  );
}
