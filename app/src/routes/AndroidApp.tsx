import { useScreenView } from '../analytics.js';
import { PLAY_OPT_IN_URL, PLAY_STORE_URL, TESTER_GROUP_URL } from '../components/androidAppLinks.js';

export function AndroidApp() {
  useScreenView('android-app');

  return (
    <main className="page prose">
      <h1>Android app</h1>
      <p>
        The Poster Walls Android app is in closed testing on Google Play, and anyone can join. Use the Google
        account that is signed in to Google Play on your phone for all three steps.
      </p>
      <ol>
        <li>
          <a href={TESTER_GROUP_URL}>Join the testers group</a>.
        </li>
        <li>
          <a href={PLAY_OPT_IN_URL}>Opt in to testing</a> and press Become a tester.
        </li>
        <li>
          <a href={PLAY_STORE_URL}>Install from Google Play</a>.
        </li>
      </ol>
      <p>
        Sign in with the same account as on the website to see the same projects. Updates arrive through Google
        Play, and you can leave the test from the opt-in page at any time.
      </p>
    </main>
  );
}
