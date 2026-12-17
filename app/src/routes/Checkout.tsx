import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useScreenView } from '../analytics.js';
import { loadPaddle } from '../billing/loadPaddle.js';
import { paddleCheckoutConfig } from '../billing/checkoutConfig.js';

/** Paddle's default payment link: links in Paddle's emails open checkout here. */
export function Checkout() {
  useScreenView('checkout');
  const config = useMemo(() => paddleCheckoutConfig(), []);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (config !== null) loadPaddle(config).catch(() => setFailed(true));
  }, [config]);

  return (
    <div className="page">
      <div className="pagehead">
        <h1>Checkout</h1>
      </div>
      <p>
        {config === null
          ? 'Checkout is not available yet.'
          : failed
            ? "Checkout couldn't load. Refresh the page to try again."
            : 'Your checkout opens on this page.'}
      </p>
      <p>
        <Link to="/account">Go to your account</Link>
      </p>
    </div>
  );
}
