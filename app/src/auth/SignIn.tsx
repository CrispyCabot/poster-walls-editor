import { SignInScreen, type SignInScreenProps } from '@chrisbridewell/auth';
import { Link } from 'react-router';
import { PRIVACY_URL, TERMS_URL } from '../components/legalLinks.js';

export function SignIn({ initialStep }: Pick<SignInScreenProps, 'initialStep'>) {
  return (
    <SignInScreen
      appName="Poster Walls"
      initialStep={initialStep ?? 'signIn'}
      footer={
        <>
          <Link to="/">Back to the start</Link> · <a href={TERMS_URL}>Terms of Service</a> ·{' '}
          <a href={PRIVACY_URL}>Privacy Policy</a>
        </>
      }
    />
  );
}
