import { Link } from 'react-router';
import { COPYRIGHT_URL, PRIVACY_URL, REFUNDS_URL, TERMS_URL } from './legalLinks.js';

export function SiteFooter() {
  return (
    <footer className="sitefooter">
      <Link to="/pricing">Pricing</Link>
      <Link to="/help">Help</Link>
      <a href={TERMS_URL}>Terms</a>
      <a href={REFUNDS_URL}>Refunds</a>
      <a href={PRIVACY_URL}>Privacy</a>
      <a href={COPYRIGHT_URL}>Copyright</a>
    </footer>
  );
}
