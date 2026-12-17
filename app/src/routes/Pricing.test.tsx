import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Pricing } from './Pricing.js';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

function openCheckout() {
  vi.stubEnv('VITE_PADDLE_CHECKOUT', 'true');
  vi.stubEnv('VITE_PADDLE_CLIENT_TOKEN', 'test_token');
  vi.stubEnv('VITE_PADDLE_PRICE_MONTHLY', 'pri_month');
  vi.stubEnv('VITE_PADDLE_PRICE_YEARLY', 'pri_year');
}

describe('Pricing', () => {
  it('says Pro is coming soon while checkout is off', () => {
    vi.stubEnv('VITE_PADDLE_CHECKOUT', 'false');
    render(<Pricing />, { wrapper: MemoryRouter });
    expect(screen.getByText('Pro coming soon.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Go Pro/ })).not.toBeInTheDocument();
  });

  it('offers both plans once checkout is on', () => {
    openCheckout();
    render(<Pricing />, { wrapper: MemoryRouter });
    expect(screen.getByRole('button', { name: 'Go Pro for $4 a month' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Or $36 a year' })).toBeInTheDocument();
    expect(screen.queryByText('Coming soon')).not.toBeInTheDocument();
  });
});
