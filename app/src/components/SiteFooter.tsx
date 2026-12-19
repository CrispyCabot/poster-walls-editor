import { ConsentSettingsButton } from '@chrisbridewell/analytics';
import { Link } from 'react-router';
import { analyticsBuiltIn } from '../analytics.js';
import { isNativeApp } from '../platform.js';
import { COPYRIGHT_URL, PRIVACY_URL, REFUNDS_URL, TERMS_URL } from './legalLinks.js';

export function SiteFooter() {
  return (
    <footer className="sitefooter">
      {!isNativeApp && <Link to="/pricing">Pricing</Link>}
      {!isNativeApp && <Link to="/android">Android app</Link>}
      <Link to="/guides">Guides</Link>
      <Link to="/help">Help</Link>
      <Link to="/feedback">Feedback</Link>
      <a href={TERMS_URL}>Terms</a>
      <a href={REFUNDS_URL}>Refunds</a>
      <a href={PRIVACY_URL}>Privacy</a>
      <a href={COPYRIGHT_URL}>Copyright</a>
      {analyticsBuiltIn && <ConsentSettingsButton label="Cookie settings" />}
    </footer>
  );
}
