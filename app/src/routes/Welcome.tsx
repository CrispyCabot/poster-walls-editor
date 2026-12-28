import { Link, useNavigate } from 'react-router';
import { PLAN_A_GALLERY_WALL } from './guides/guideList.js';

export function Welcome() {
  const navigate = useNavigate();

  return (
    <div className="gate">
      <h1>Plan the wall before you drill it.</h1>
      <p>
        Poster Walls Editor is a free gallery wall planner. Enter a wall's real dimensions, mark the doors,
        windows and outlets already on it, and lay out your posters and frames to scale. Then print a sheet
        showing where each one hangs. Start right away with no account: your projects are saved on your device,
        and a free account keeps them safe and on every device.
      </p>
      <div className="gate__actions">
        <button type="button" className="btn--primary" onClick={() => void navigate('/projects')}>
          Start planning
        </button>
        <button type="button" onClick={() => void navigate('/sign-in')}>
          Sign in
        </button>
        <button type="button" onClick={() => void navigate('/sign-in?mode=signup')}>
          Create an account
        </button>
      </div>
      <p className="gate__more">
        New to gallery walls? Read <Link to={PLAN_A_GALLERY_WALL.path}>how to plan a gallery wall</Link>, or see{' '}
        <Link to="/pricing">what the free plan includes</Link>.
      </p>
    </div>
  );
}
