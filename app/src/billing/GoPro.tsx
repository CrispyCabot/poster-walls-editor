import { useNavigate } from 'react-router';

export function GoPro() {
  const navigate = useNavigate();

  return (
    <div>
      <p>Pro gives you 100 projects, 25 walls per project, 500 posters per project and 1,000 of your own images.</p>
      <p>
        <button type="button" className="btn--primary" onClick={() => void navigate('/checkout?plan=monthly')}>
          Go Pro for $4 a month
        </button>{' '}
        <button type="button" onClick={() => void navigate('/checkout?plan=yearly')}>
          Or $36 a year
        </button>
      </p>
      <p className="muted">Prices in US dollars. Sales tax or VAT is added at checkout where it applies.</p>
    </div>
  );
}
