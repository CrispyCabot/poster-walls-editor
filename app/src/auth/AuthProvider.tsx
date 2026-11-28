import { CognitoAuthProvider, useCognitoAuth, type AuthStatus } from '@chrisbridewell/auth';
import { useMemo, type ReactNode } from 'react';
import { getConfig } from '../config.js';

interface AuthValue {
  status: AuthStatus;
  /** Sent as the API's bearer token; the API verifies access tokens. */
  accessToken: string | null;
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
      signOut: auth.signOut,
    }),
    [auth],
  );
}
