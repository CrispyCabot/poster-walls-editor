import { useScreenView } from '../../analytics.js';
import { GuideLinks } from './GuideLinks.js';

export function Guides() {
  useScreenView('guides');

  return (
    <main className="page prose">
      <h1>Gallery wall guides</h1>
      <p>
        Short guides to planning and hanging a gallery wall. Each one ends with how to do it in Poster Walls
        Editor, the free gallery wall planner.
      </p>
      <GuideLinks />
    </main>
  );
}
