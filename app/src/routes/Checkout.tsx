import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useScreenView } from '../analytics.js';
import { checkoutPlan, type CheckoutPlan } from '../billing/checkoutPlan.js';
import { paddleCheckoutConfig } from '../billing/checkoutConfig.js';
import { PaymentLinkCheckout } from '../billing/PaymentLinkCheckout.js';
import { ProCheckout } from '../billing/ProCheckout.js';
import { RequireAuth } from '../components/RequireAuth.js';

/** Buying Pro, and Paddle's default payment link for the `_ptxn` links in its emails. */
export function Checkout() {
  useScreenView('checkout');
  const config = useMemo(() => paddleCheckoutConfig(), []);
  const [params, setParams] = useSearchParams();
  const paymentLink = params.has('_ptxn');

  function changePlan(plan: CheckoutPlan) {
    setParams({ plan }, { replace: true });
  }

  return (
    <div className="page page--checkout">
      <div className="pagehead">
        <h1>{paymentLink ? 'Checkout' : 'Go Pro'}</h1>
      </div>
      {config === null ? (
        <>
          <p>Checkout is not available yet.</p>
          <p>
            <Link to="/account">Go to your account</Link>
          </p>
        </>
      ) : paymentLink ? (
        <PaymentLinkCheckout config={config} />
      ) : (
        <RequireAuth>
          <ProCheckout config={config} plan={checkoutPlan(params.get('plan'))} onPlanChange={changePlan} />
        </RequireAuth>
      )}
    </div>
  );
}
