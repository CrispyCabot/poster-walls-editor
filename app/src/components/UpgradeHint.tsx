import { Link } from 'react-router';

/** Follows a Free plan limit note, pointing to the Account page where Pro is bought. */
export function UpgradeHint() {
  return (
    <>
      {' '}
      <Link to="/account">Upgrade to Pro</Link> for higher limits.
    </>
  );
}
