import { DeleteAccountPanel } from '@chrisbridewell/auth';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useScreenView } from '../analytics.js';
import { deleteAccount } from '../api/deleteAccount.js';
import { PLAN_NAMES, countOf } from '../api/planLabels.js';
import { useAccount } from '../api/queries.js';
import { ManageBilling } from '../billing/ManageBilling.js';
import { paddleCheckoutConfig } from '../billing/checkoutConfig.js';
import { GoPro } from '../billing/GoPro.js';
import { AccountDataSummary } from '../components/AccountDataSummary.js';
import { AiAssistantPanel } from '../components/AiAssistantPanel.js';
import { DownloadMyData } from '../components/DownloadMyData.js';
import { isNativeApp } from '../platform.js';
import { clearOfflineCopies } from '../offline/offlineStore.js';

export function Account() {
  const account = useAccount();
  const queryClient = useQueryClient();
  useScreenView('account');
  const summary = account.data;
  const checkout = paddleCheckoutConfig();

  return (
    <div className="page">
      <div className="pagehead">
        <h1>Account</h1>
      </div>

      <section className="card">
        <h3>Plan</h3>
        {summary === undefined ? (
          <p className="muted">{account.error ? 'Could not load your plan.' : 'Loading…'}</p>
        ) : (
          <p>
            {PLAN_NAMES[summary.plan]} plan · {countOf(summary.usage.projects, summary.limits.projects, 'projects')} ·{' '}
            {countOf(summary.usage.images, summary.limits.images, 'images')}
          </p>
        )}
        {!isNativeApp && summary?.billing != null && <ManageBilling billing={summary.billing} />}
        {summary !== undefined && summary.plan === 'free' && checkout !== null && (
          <GoPro />
        )}
        {!isNativeApp && summary !== undefined && summary.plan === 'free' && checkout === null && (
          <p className="muted">
            Pro is coming soon. <Link to="/pricing">See what it includes</Link>.
          </p>
        )}
      </section>

      <AiAssistantPanel />

      <DownloadMyData />

      <section className="dangerzone" aria-labelledby="danger-zone-title">
        <h2 id="danger-zone-title">Danger zone</h2>
        <DeleteAccountPanel
          appName="Poster Walls"
          appDataSummary={<AccountDataSummary />}
          onDelete={async (session) => {
            await deleteAccount(session.accessToken);
            queryClient.clear();
            if (isNativeApp) await clearOfflineCopies();
          }}
        />
      </section>
    </div>
  );
}
