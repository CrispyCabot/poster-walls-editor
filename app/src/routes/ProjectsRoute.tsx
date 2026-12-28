import { useAuth } from '../auth/AuthProvider.js';
import { useOnline } from '../offline/useOnline.js';
import { isNativeApp } from '../platform.js';
import { LocalProjects } from './LocalProjects.js';
import { OfflineProjects } from './OfflineProjects.js';
import { Projects } from './Projects.js';

/** Signed out, projects live on this device; signed in, in the account. The app offline shows what it has saved. */
export function ProjectsRoute() {
  const { status } = useAuth();
  const online = useOnline();

  if (isNativeApp && !online) return <OfflineProjects />;
  if (status === 'loading') return <p className="notice">Restoring your session…</p>;
  if (status === 'signed-out') return <LocalProjects />;
  return <Projects />;
}
