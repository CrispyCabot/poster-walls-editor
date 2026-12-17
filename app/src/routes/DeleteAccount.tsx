import { DeleteAccountPage } from '@chrisbridewell/auth';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useScreenView } from '../analytics.js';
import { deleteAccount } from '../api/deleteAccount.js';
import { AccountDataSummary } from '../components/AccountDataSummary.js';
import { clearOfflineCopies } from '../offline/offlineStore.js';
import { isNativeApp } from '../platform.js';

export function DeleteAccount() {
  const queryClient = useQueryClient();
  useScreenView('delete_account');

  return (
    <DeleteAccountPage
      appName="Poster Walls"
      appDataSummary={<AccountDataSummary />}
      onDelete={async (session) => {
        await deleteAccount(session.accessToken);
        queryClient.clear();
        if (isNativeApp) await clearOfflineCopies();
      }}
      footer={<Link to="/">Back to the start</Link>}
    />
  );
}
