import '@testing-library/jest-dom/vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { paddleCheckoutConfig } from './billing/checkoutConfig.js';
import { SiteFooter } from './components/SiteFooter.js';
import { UpgradeHint } from './components/UpgradeHint.js';

vi.mock('./platform.js', () => ({ isNativeApp: true }));

describe('in the Android app', () => {
  it('has no Paddle checkout even when the build is configured for one', () => {
    expect(
      paddleCheckoutConfig({
        VITE_PADDLE_CHECKOUT: 'true',
        VITE_PADDLE_CLIENT_TOKEN: 'test_token',
        VITE_PADDLE_PRICE_MONTHLY: 'pri_monthly',
        VITE_PADDLE_PRICE_YEARLY: 'pri_yearly',
      }),
    ).toBeNull();
  });

  it('shows no upgrade link', () => {
    const { container } = render(
      <MemoryRouter>
        <UpgradeHint />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('leaves Pricing and the Android app link out of the footer', () => {
    const { queryByRole, getByRole } = render(
      <MemoryRouter>
        <SiteFooter />
      </MemoryRouter>,
    );
    expect(queryByRole('link', { name: 'Pricing' })).toBeNull();
    expect(queryByRole('link', { name: 'Android app' })).toBeNull();
    expect(getByRole('link', { name: 'Help' })).toBeInTheDocument();
  });
});
