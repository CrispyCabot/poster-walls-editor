import { Link } from 'react-router';

export function TryTheEditor() {
  return (
    <p>
      <Link to="/sign-in?mode=signup">Create a free account</Link> to plan your own wall, or read the other{' '}
      <Link to="/guides">gallery wall guides</Link>.
    </p>
  );
}
