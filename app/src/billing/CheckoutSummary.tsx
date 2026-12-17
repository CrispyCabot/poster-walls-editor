import { REFUNDS_URL } from '../components/legalLinks.js';
import { everyCycle, formatMoney } from './checkoutText.js';
import type { PaddleCheckoutData } from './PaddleCheckoutData.js';

/** Paddle requires inline checkouts to show what is bought, the totals with tax and the renewal terms next to the frame. */
export function CheckoutSummary({ data }: { data: PaddleCheckoutData | null }) {
  if (data === null) {
    return (
      <div className="card checkout__summary">
        <h3>Your order</h3>
        <p className="muted">Loading your order…</p>
      </div>
    );
  }

  const money = (amount: number) => formatMoney(amount, data.currency_code);
  const cycle = data.items.find((item) => item.billing_cycle !== null)?.billing_cycle ?? null;

  return (
    <div className="card checkout__summary">
      <h3>Your order</h3>
      {data.items.map((item) => (
        <div key={item.price_id} className="checkout__item">
          <p className="checkout__product">{item.product.name}</p>
          {item.price_name !== null && <p>{item.price_name}</p>}
          {item.product.description !== null && <p className="muted">{item.product.description}</p>}
        </div>
      ))}
      <dl className="checkout__totals">
        <dt>Subtotal</dt>
        <dd>{money(data.totals.subtotal)}</dd>
        {data.totals.discount > 0 && (
          <>
            <dt>Discount</dt>
            <dd>−{money(data.totals.discount)}</dd>
          </>
        )}
        <dt>Tax</dt>
        <dd>{money(data.totals.tax)}</dd>
        <dt className="checkout__total">Total today</dt>
        <dd className="checkout__total">{money(data.totals.total)}</dd>
      </dl>
      {cycle !== null && data.recurring_totals !== null && (
        <p>
          Renews automatically {everyCycle(cycle)} at {money(data.recurring_totals.total)} until you cancel.
        </p>
      )}
      <p className="muted">
        Cancel any time from your account. Full refund within 30 days, see the <a href={REFUNDS_URL}>Refund Policy</a>.
        Payments are handled by Paddle.com, our merchant of record.
      </p>
    </div>
  );
}
