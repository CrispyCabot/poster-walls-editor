import { useState } from 'react';
import { apiFetch } from '../api/client.js';
import type { BillingSummary } from '../api/BillingSummary.js';
import { useAuth } from '../auth/AuthProvider.js';
import { billingStatusText } from './billingStatusText.js';

export function ManageBilling({ billing }: { billing: BillingSummary }) {
  const { accessToken } = useAuth();
  const [state, setState] = useState<'idle' | 'opening' | 'failed'>('idle');

  async function open() {
    if (accessToken === null) return;
    setState('opening');
    try {
      const { url } = await apiFetch<{ url: string }>('/billing/portal', accessToken, { method: 'POST' });
      window.location.assign(url);
    } catch {
      setState('failed');
    }
  }

  return (
    <div>
      <p>{billingStatusText(billing)}</p>
      <p>
        <button type="button" disabled={state === 'opening'} onClick={() => void open()}>
          Manage billing
        </button>
      </p>
      {state === 'failed' && <p className="muted">Billing couldn't open. Try again in a moment.</p>}
      <p className="muted">Change your card, download invoices or cancel. Payments are handled by Paddle.</p>
    </div>
  );
}
