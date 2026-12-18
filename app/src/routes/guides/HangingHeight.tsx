import { Link } from 'react-router';
import { useScreenView } from '../../analytics.js';
import { FRAME_SPACING, HANGING_HEIGHT } from './guideList.js';
import { TryTheEditor } from './TryTheEditor.js';

export function HangingHeight() {
  useScreenView('guide-hanging-height');

  return (
    <main className="page prose">
      <h1>{HANGING_HEIGHT.title}</h1>
      <p>
        The usual rule is to put the <strong>center of the picture 57 to 60 inches</strong> (145 to 152 cm)
        above the floor, about the eye level of an adult standing. Many galleries use 57 inches.
      </p>

      <h2>A group of frames</h2>
      <p>
        Treat the whole group as one picture: put the center of the group, not of each frame, at 57 to 60
        inches. Over a sofa or sideboard, the 8 to 10 inch gap above the furniture decides the height instead
        (see <Link to={FRAME_SPACING.path}>how far apart to hang frames</Link>).
      </p>

      <h2>Where the nail goes</h2>
      <p>The nail sits higher than the center of the frame. To find its height:</p>
      <ol>
        <li>Start with the height you want the center of the frame at, for example 58 inches.</li>
        <li>Add half the frame's height. For a 24 inch frame that is 12, giving 70 inches: the top of the frame.</li>
        <li>
          Subtract how far the hook, or the wire pulled tight, sits below the top of the frame. With 3 inches,
          the nail goes at 67 inches.
        </li>
      </ol>

      <h2>Hanging heights in Poster Walls Editor</h2>
      <p>
        Lay the wall out to scale, and the printed dimensions sheet gives each frame's height from the floor to
        the bottom of its frame. Add the frame's height and subtract the drop to its hook to get the nail
        height for each one.
      </p>
      <TryTheEditor />
    </main>
  );
}
