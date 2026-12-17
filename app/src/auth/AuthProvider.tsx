import { CognitoAuthProvider, useCognitoAuth, type AuthStatus } from '@chrisbridewell/auth';
import { useMemo, type ReactNode } from 'react';
import { getConfig } from '../config.js';
import { clearOfflineCopies } from '../offline/offlineStore.js';
import { isNativeApp } from '../platform.js';

interface AuthValue {
  status: AuthStatus;
  /** Sent as the API's bearer token; the API verifies access tokens. */
  accessToken: string | null;
  /** The signed-in Cognito user, whose copies the app keeps for offline viewing. */
  sub: string | null;
  signOut: () => Promise<void>;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { userPoolId, userPoolClientId } = getConfig();
  return <CognitoAuthProvider config={{ userPoolId, userPoolClientId }}>{children}</CognitoAuthProvider>;
}

export function useAuth(): AuthValue {
  const auth = useCognitoAuth();
  return useMemo(
    () => ({
      status: auth.status,
      accessToken: auth.session?.accessToken ?? null,
      sub: auth.session?.sub ?? null,
      signOut: async () => {
        if (isNativeApp) await clearOfflineCopies();
        await auth.signOut();
      },
    }),
    [auth],
  );
}
