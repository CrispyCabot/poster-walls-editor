import { Link } from 'react-router';
import { useScreenView } from '../../analytics.js';
import { FRAME_SPACING, HANGING_HEIGHT } from './guideList.js';
import { TryTheEditor } from './TryTheEditor.js';

export function FrameSpacing() {
  useScreenView('guide-frame-spacing');

  return (
    <main className="page prose">
      <h1>{FRAME_SPACING.title}</h1>
      <p>
        Most gallery walls use a gap of <strong>2 to 3 inches</strong> (5 to 8 cm) between frames. Keeping the
        gap the same everywhere matters more than the exact number.
      </p>

      <h2>Between frames</h2>
      <ul>
        <li>Small frames read as one group with tighter gaps, around 1.5 to 2 inches.</li>
        <li>Large frames, or a group on a wide wall, can take 3 to 4 inches.</li>
        <li>
          Measure from edge to edge, not from the center of one frame to the next, so mixed sizes still look
          evenly spaced.
        </li>
        <li>In a grid, use the same gap across and down.</li>
      </ul>

      <h2>Above furniture</h2>
      <p>
        Leave about <strong>8 to 10 inches</strong> between the top of a sofa, bed or sideboard and the bottom
        of the lowest frame, so the art and the furniture read together. That gap decides the height of a group
        over furniture; on an empty wall go by eye level instead (see{' '}
        <Link to={HANGING_HEIGHT.path}>how high to hang pictures</Link>).
      </p>

      <h2>From the edges of the wall</h2>
      <p>
        Leave more space between the group and a corner, door frame or ceiling than between the frames
        themselves, so the group looks placed rather than squeezed in.
      </p>

      <h2>Spacing frames in Poster Walls Editor</h2>
      <p>
        Frames snap into line with each other, the wall edges and anything on the wall, which keeps gaps even
        as you drag. The printed dimensions sheet lists the gap from each frame to its nearest neighbour,
        obstruction or wall edge on every side, so you can check the spacing before you hang anything.
      </p>
      <TryTheEditor />
    </main>
  );
}
