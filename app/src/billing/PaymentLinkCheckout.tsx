import { useEffect, useState } from 'react';
import { CheckoutSummary } from './CheckoutSummary.js';
import { CHECKOUT_FRAME_CLASS } from './inlineCheckoutSettings.js';
import { loadPaddle } from './loadPaddle.js';
import type { PaddleCheckoutConfig } from './PaddleCheckoutConfig.js';
import type { PaddleJs } from './PaddleJs.js';
import { useCheckoutEvents } from './useCheckoutEvents.js';

/** Paddle's emailed links carry `_ptxn`; Paddle.js opens that transaction into the frame by itself once it loads. */
export function PaymentLinkCheckout({ config }: { config: PaddleCheckoutConfig }) {
  const { data, completed } = useCheckoutEvents();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let loaded: PaddleJs | null = null;
    loadPaddle(config).then(
      (paddle) => {
        loaded = paddle;
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
      loaded?.Checkout.close();
    };
  }, [config]);

  if (completed) return <p className="notice">Thanks, your payment went through.</p>;

  return (
    <>
      {failed && <p className="notice notice--alert">Checkout couldn't load. Refresh the page to try again.</p>}
      <div className="checkout">
        <CheckoutSummary data={data} />
        <div className={CHECKOUT_FRAME_CLASS} />
      </div>
    </>
  );
}
