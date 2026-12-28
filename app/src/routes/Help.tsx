import { Link } from 'react-router';
import { useScreenView } from '../analytics.js';
import { AiAssistantPanel } from '../components/AiAssistantPanel.js';
import { paddleCheckoutConfig } from '../billing/checkoutConfig.js';
import { COPYRIGHT_URL, PRIVACY_URL, REFUNDS_URL } from '../components/legalLinks.js';
import { SupportEmail } from '../components/SupportEmail.js';
import { GuideLinks } from './guides/GuideLinks.js';

export function Help() {
  useScreenView('help');
  const checkoutOpen = paddleCheckoutConfig() !== null;

  return (
    <main className="page prose">
      <h1>Help</h1>
      <p>
        Poster Walls Editor helps you plan a gallery wall before you put holes in it. Questions not answered
        here go to <SupportEmail />; replies usually come within 2 business days.
      </p>

      <h2>Getting started</h2>
      <ol>
        <li>
          <strong>Create a project</strong> for the room or wall you are planning.
        </li>
        <li>
          <strong>Add a wall</strong> with its real width and height, then add what is already on it: doors,
          windows, outlets, switches.
        </li>
        <li>
          <strong>Build your poster library</strong>: each poster's frame size, and an image or a color.
        </li>
        <li>
          <strong>Edit</strong>: a project opens read-only. Press Edit to change it, then Save changes, Cancel to
          throw the changes away, or Move to new project to save them as a new project and leave this one as it
          was. Undo, or Ctrl+Z (Cmd+Z on Mac), takes back the last change.
        </li>
        <li>
          <strong>Arrange</strong>: drag posters onto the wall. Everything is to scale, so what fits on screen
          fits on the wall. Posters snap into line with each other, obstructions and the wall edges; hold Alt
          (Option on Mac) while dragging to place one freely, or turn off Snap above the wall on a touch screen.
        </li>
        <li>
          <strong>Print</strong>: the dimensions sheet shows each poster's height from the floor to the bottom of
          its frame and the gap to its neighbours on every side. Without color the posters are numbered for a
          black-and-white printer; with color they are drawn with their artwork, and a poster with no image shows its name. Choose color without dimensions
          to print just each wall's picture, filling the page. Measurements are in fractions of an inch, rounded to
          the nearest 1/16" unless you pick a coarser step.
        </li>
        <li>
          <strong>Add the finished wall</strong>: once everything is hung, open the project and press Add a photo
          under the wall. Each wall keeps one photo of the real thing beside its plan, and it doesn't count toward
          your uploaded images.
        </li>
      </ol>

      <h2>Using it without an account</h2>
      <ul>
        <li>
          <strong>No sign-in needed</strong>: press Start planning on the home page and everything works, with the
          Free plan's limits. Projects are saved in your browser, or on your phone in the Android app, and nowhere
          else.
        </li>
        <li>
          <strong>Keep them safe</strong>: clearing browsing data, or the app's data, deletes them. Make a free
          account, sign in, and press Move to my account on the Projects page to keep them and open them anywhere.
        </li>
        <li>
          <strong>AI assistants</strong> connect to an account, so they see projects once they are in one.
        </li>
      </ul>

      <h2>Gallery wall guides</h2>
      <GuideLinks />

      <h2>Plans and limits</h2>
      <p>
        The free plan includes 5 projects, 1 wall per project, 50 posters per project and 5 uploaded images. Pro
        raises these to 100 projects, 25 walls, 500 posters and 1,000 images. Your usage is shown on the Projects
        page. See <Link to="/pricing">Pricing</Link>.
      </p>
      <p>
        At a limit, the app tells you which one you reached. If you go over a limit (for example when Pro ends),
        nothing is deleted: the extra projects, walls and posters become read-only, and you can still view, print
        and delete them.
      </p>

      {checkoutOpen && (
        <>
          <h2>Billing</h2>
          <ul>
            <li>
              <strong>Upgrade</strong>: Account page, Go Pro. Pro is $4 a month or $36 a year, plus sales tax or VAT
              where it applies, and starts as soon as the payment goes through.
            </li>
            <li>
              <strong>Receipts, card and cancelling</strong>: Account page, Manage billing. Cancelling keeps Pro until
              the end of the period you paid for. If you can't sign in, find your order at{' '}
              <a href="https://paddle.net">paddle.net</a> with the email you paid with.
            </li>
            <li>
              <strong>Refunds</strong>: a full refund within 30 days of any payment; email <SupportEmail />. See the{' '}
              <a href={REFUNDS_URL}>Refund Policy</a>.
            </li>
            <li>
              <strong>Who charges you</strong>: our order process is conducted by our online reseller Paddle.com,
              which is the Merchant of Record for all our orders, so your statement shows Paddle.
            </li>
          </ul>
        </>
      )}

      <h2>Images</h2>
      <ul>
        <li>
          Uploads can be up to 10 MB (25 MB on Pro). Each image is resized to at most 2,400 pixels on its longest
          side and saved as WebP, which keeps walls quick to load.
        </li>
        <li>Only upload images you own or have permission to use. Most posters are someone else's artwork.</li>
        <li>An image is deleted when no poster uses it any more, or when its project is deleted.</li>
        <li>
          A finished wall photo is resized the same way. It is deleted when you remove or replace it, or when its
          wall or project is deleted.
        </li>
      </ul>

      <h2>Sharing</h2>
      <p>
        Projects are private unless you make one public. A public project, its walls, its images and its finished
        wall photos can be seen
        by anyone with the link and can appear in public browsing. You can make it private again at any time. An
        image in a private project can be opened by anyone who has its exact web address, so do not upload
        anything you need to keep secret.
      </p>

      <AiAssistantPanel />

      <h2>Your data</h2>
      <ul>
        <li>
          <strong>Export a project</strong>: open it and press Export for a file with its walls, posters,
          arrangement and pictures. Import projects on the Projects page brings it back, into your account when
          you're signed in or onto your device when you aren't.
        </li>
        <li>
          <strong>Print</strong> or save the dimensions sheet as a PDF. For a full copy of your account and
          projects, use Download my data on the <Link to="/account">Account page</Link>.
        </li>
        <li>
          <strong>Delete your account</strong>: Account page, Delete account, or the{' '}
          <Link to="/delete-account">delete account page</Link>. It deletes your projects, images and account in
          every app on chrisbridewell.dev.
        </li>
        <li>
          How your data is handled: <a href={PRIVACY_URL}>Privacy Policy</a>.
        </li>
      </ul>

      <h2>Report a problem</h2>
      <ul>
        <li>
          <strong>Something broken</strong>: email <SupportEmail /> with what you did and what happened. A
          screenshot helps.
        </li>
        <li>
          <strong>A public project that breaks the rules</strong>: email support.
        </li>
        <li>
          <strong>Your artwork used without permission</strong>: follow the{' '}
          <a href={COPYRIGHT_URL}>Copyright Policy</a>.
        </li>
      </ul>
    </main>
  );
}
