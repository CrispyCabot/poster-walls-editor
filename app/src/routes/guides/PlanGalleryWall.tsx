import { Link } from 'react-router';
import { useScreenView } from '../../analytics.js';
import { FRAME_SPACING, HANGING_HEIGHT, PLAN_A_GALLERY_WALL } from './guideList.js';
import { TryTheEditor } from './TryTheEditor.js';

export function PlanGalleryWall() {
  useScreenView('guide-plan-a-gallery-wall');

  return (
    <main className="page prose">
      <h1>{PLAN_A_GALLERY_WALL.title}</h1>
      <p>
        A gallery wall looks planned when the gaps are even and the group sits at the right height. Planning it
        on paper or on screen first means you drill each hole once.
      </p>

      <h2>1. Measure the wall</h2>
      <p>
        Write down the wall's width and height, and where everything already on it sits: doors, windows,
        outlets, light switches, thermostats and vents. Measure each one from the floor and from a corner.
      </p>

      <h2>2. Decide how much of the wall to use</h2>
      <p>
        Above a sofa, bed or sideboard, a group about two thirds the width of the furniture looks balanced. On
        an empty wall, leave clear space at the edges and below the ceiling so the group does not look cramped.
      </p>

      <h2>3. Pick a layout</h2>
      <ul>
        <li>
          <strong>Grid</strong>: frames of the same size in rows and columns with equal gaps. Tidy and easy to
          hang.
        </li>
        <li>
          <strong>Salon</strong>: mixed sizes fitted together with the same gap between neighbours. Start with
          the largest piece near the middle.
        </li>
        <li>
          <strong>Along a line</strong>: frames share a top edge, a bottom edge or a center line, which suits a
          hallway or a long sofa.
        </li>
      </ul>

      <h2>4. Measure the frames</h2>
      <p>
        Use each frame's outside size, not the size of the print inside it, and note where its hook or wire
        sits. The hanging point decides where the nail goes.
      </p>

      <h2>5. Lay it out to scale</h2>
      <p>
        Cut paper templates and tape them to the wall, or lay the wall out on screen. Keep the gaps the same all
        the way round; see <Link to={FRAME_SPACING.path}>how far apart to hang frames</Link>. Put the center of
        the whole group at eye level; see <Link to={HANGING_HEIGHT.path}>how high to hang pictures</Link>.
      </p>

      <h2>6. Mark and hang</h2>
      <p>
        Mark each nail from your plan, starting with the center piece and working outwards, and check each
        frame with a level as you go.
      </p>

      <h2>Planning it in Poster Walls Editor</h2>
      <p>
        Poster Walls Editor is a free gallery wall planner. Enter the wall's real size, add its doors, windows
        and outlets, then add your frames and drag them into place. Everything is drawn to scale and frames
        snap into line with each other and the edges. When it looks right, print the dimensions sheet: it gives
        each frame's height from the floor and the gap to its neighbours on every side.
      </p>
      <TryTheEditor />
    </main>
  );
}
