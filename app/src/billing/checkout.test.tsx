import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { checkoutPlan, priceIdFor } from './checkoutPlan.js';
import { CheckoutSummary } from './CheckoutSummary.js';
import { everyCycle } from './checkoutText.js';
import type { PaddleCheckoutData } from './PaddleCheckoutData.js';

afterEach(cleanup);

const config = { environment: 'sandbox' as const, clientToken: 'test_token', monthlyPriceId: 'pri_month', yearlyPriceId: 'pri_year' };

const order: PaddleCheckoutData = {
  currency_code: 'USD',
  items: [
    {
      price_id: 'pri_year',
      price_name: 'Yearly',
      product: { name: 'Poster Walls Pro', description: 'Higher limits for big walls.' },
      billing_cycle: { interval: 'year', frequency: 1 },
    },
  ],
  totals: { subtotal: 36, discount: 0, tax: 2.16, total: 38.16 },
  recurring_totals: { subtotal: 36, discount: 0, tax: 2.16, total: 38.16 },
};

describe('checkoutPlan', () => {
  it('starts on monthly unless the link asks for yearly', () => {
    expect(checkoutPlan(null)).toBe('monthly');
    expect(checkoutPlan('yearly')).toBe('yearly');
    expect(priceIdFor(config, 'monthly')).toBe('pri_month');
    expect(priceIdFor(config, 'yearly')).toBe('pri_year');
  });
});

describe('everyCycle', () => {
  it('names the billing period', () => {
    expect(everyCycle({ interval: 'month', frequency: 1 })).toBe('every month');
    expect(everyCycle({ interval: 'month', frequency: 3 })).toBe('every 3 months');
  });
});

describe('CheckoutSummary', () => {
  it('shows the product, the totals with tax and the renewal terms', () => {
    render(<CheckoutSummary data={order} />);
    expect(screen.getByText('Poster Walls Pro')).toBeInTheDocument();
    expect(screen.getByText('$2.16')).toBeInTheDocument();
    expect(screen.getByText('Total today').nextSibling).toHaveTextContent('$38.16');
    expect(screen.getByText(/Renews automatically every year at \$38\.16/)).toBeInTheDocument();
    expect(screen.queryByText('Discount')).not.toBeInTheDocument();
  });

  it('waits for Paddle before showing totals', () => {
    render(<CheckoutSummary data={null} />);
    expect(screen.getByText('Loading your order…')).toBeInTheDocument();
  });
});
