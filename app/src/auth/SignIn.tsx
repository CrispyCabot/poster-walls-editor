import { SignInScreen, type SignInScreenProps } from '@chrisbridewell/auth';
import { Link } from 'react-router';

export function SignIn({ initialStep }: Pick<SignInScreenProps, 'initialStep'>) {
  return (
    <SignInScreen
      appName="Poster Walls"
      initialStep={initialStep ?? 'signIn'}
      footer={<Link to="/">Back to the start</Link>}
    />
  );
}
