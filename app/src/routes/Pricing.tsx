import { useNavigate } from 'react-router';
import { useScreenView } from '../analytics.js';
import { paddleCheckoutConfig } from '../billing/checkoutConfig.js';
import { REFUNDS_URL } from '../components/legalLinks.js';
import { isNativeApp } from '../platform.js';

const ROWS: [feature: string, free: string, pro: string][] = [
  ['Price', '$0', '$4 a month, or $36 a year (3 months free)'],
  ['Projects', '5', '100'],
  ['Walls per project', '1', '25'],
  ['Posters per project', '50', '500'],
  ['Your own uploaded images', '5', '1,000'],
  ['Largest image you can upload', '10 MB', '25 MB'],
  ['Uploads per hour', '20', '100'],
  ['To-scale editor, doors, windows and outlets', 'Yes', 'Yes'],
  ['Printable dimensions sheet (where each nail goes)', 'Yes', 'Yes'],
  ['Share a project publicly', 'Yes', 'Yes'],
  ['Use it from Claude', 'Yes', 'Yes'],
];

export function Pricing() {
  useScreenView('pricing');
  const checkoutOpen = paddleCheckoutConfig() !== null;
  const navigate = useNavigate();

  return (
    <main className="page prose">
      <h1>Plan your gallery wall for free</h1>
      <p>
        Everything in Poster Walls Editor works on the free plan. Pro is for people planning more walls and
        using more of their own images.
      </p>

      <div className="tablewrap">
        <table className="plans">
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Feature</span>
              </th>
              <th scope="col">Free</th>
              <th scope="col">
                Pro {!checkoutOpen && <span className="tag">Coming soon</span>}
              </th>
            </tr>
          </thead>
          <tbody>
            {ROWS.filter(([feature]) => !(isNativeApp && feature === 'Price')).map(([feature, free, pro]) => (
              <tr key={feature}>
                <th scope="row">{feature}</th>
                <td>{free}</td>
                <td>{pro}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {checkoutOpen ? (
        <p>
          <button type="button" className="btn--primary" onClick={() => void navigate('/checkout?plan=monthly')}>
            Go Pro for $4 a month
          </button>{' '}
          <button type="button" onClick={() => void navigate('/checkout?plan=yearly')}>
            Or $36 a year
          </button>
        </p>
      ) : (
        <p className="notice">Pro coming soon.</p>
      )}

      <p className="muted">
        Prices are in US dollars. Sales tax or VAT is added at checkout where it applies.
      </p>

      <h2>Questions</h2>
      <ul>
        <li>
          <strong>Can I cancel?</strong> Any time, from your account page. You keep Pro until the end of the
          period you paid for.
        </li>
        <li>
          <strong>What happens to my walls if I stop paying?</strong> Nothing is deleted. Anything over the free
          limits becomes read-only, and you can still view, print and delete it.
        </li>
        <li>
          <strong>Refunds?</strong> Full refund within 30 days of any payment, no questions asked. See the{' '}
          <a href={REFUNDS_URL}>Refund Policy</a>.
        </li>
        <li>
          <strong>Who handles payment?</strong> Our order process is conducted by our online reseller Paddle.com,
          which is the Merchant of Record for all our orders.
        </li>
      </ul>
    </main>
  );
}
