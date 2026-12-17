import { Link } from 'react-router';
import { useAuth } from '../auth/AuthProvider.js';
import { useOnline } from '../offline/useOnline.js';
import { isNativeApp } from '../platform.js';

export function Masthead() {
  const { status, signOut } = useAuth();
  const online = useOnline();

  return (
    <header className="masthead">
      <Link className="" to="/">
        Poster Walls
      </Link>
      {(status === 'signed-in' || (isNativeApp && !online)) && (
        <Link className="" to="/projects">
          Projects
        </Link>
      )}
      <span className="masthead__spacer" />
      {status === 'signed-in' && (
        <Link className="" to="/account">
          Account
        </Link>
      )}
      {status === 'signed-in' && (
        <button type="button" className="btn--small" onClick={() => void signOut()}>
          Sign out
        </button>
      )}
    </header>
  );
}
