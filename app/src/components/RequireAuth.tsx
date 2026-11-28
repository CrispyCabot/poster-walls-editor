import type { ReactNode } from 'react';
import { useAuth } from '../auth/AuthProvider.js';
import { SignIn } from '../auth/SignIn.js';

/** Holds a route until the session is known, and signs in in place so the route resumes afterwards. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  if (status === 'loading') return <p className="notice">Restoring your session…</p>;
  if (status === 'signed-out') return <SignIn />;
  return <>{children}</>;
}
