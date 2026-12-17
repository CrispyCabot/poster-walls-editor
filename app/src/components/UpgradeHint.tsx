import { Link } from 'react-router';
import { isNativeApp } from '../platform.js';

/** Follows a Free plan limit note, pointing to the Account page where Pro is bought. Hidden in the Android app. */
export function UpgradeHint() {
  if (isNativeApp) return null;
  return (
    <>
      {' '}
      <Link to="/account">Upgrade to Pro</Link> for higher limits.
    </>
  );
}
