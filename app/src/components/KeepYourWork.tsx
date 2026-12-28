import { Link, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider.js';
import { isNativeApp } from '../platform.js';

const where = isNativeApp ? 'on this phone' : 'in this browser';

/** Asks people working without an account to make one, so their projects outlive this device. */
export function KeepYourWork({ scope }: { scope: 'project' | 'list' }) {
  const { status } = useAuth();
  const navigate = useNavigate();
  const them = scope === 'project' ? 'it' : 'them';

  if (status === 'signed-in') {
    return (
      <p className="notice" role="status">
        This project is saved only {where}. <Link to="/projects">Move it to your account</Link> to keep it safe and open it
        anywhere.
      </p>
    );
  }
  return (
    <div className="notice keepwork" role="status">
      <p>
        {scope === 'project' ? 'This project is' : 'Projects you make without an account are'} saved only {where}. Clearing{' '}
        {isNativeApp ? "the app's data" : 'browsing data'} or losing the device loses {them}. Make a free account to keep your
        walls safe, open them on any device and work on them with an AI assistant. Once you're signed in, you can move{' '}
        {them} into the account.
      </p>
      <p className="keepwork__actions">
        <button type="button" className="btn--primary btn--small" onClick={() => void navigate('/sign-in?mode=signup&next=/projects')}>
          Make a free account
        </button>
        <button type="button" className="btn--small" onClick={() => void navigate('/sign-in?next=/projects')}>
          Sign in
        </button>
      </p>
    </div>
  );
}
