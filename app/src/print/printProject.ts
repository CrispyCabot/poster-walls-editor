import type { LengthMode } from '@pwe/layout-engine';
import type { PrintChoices } from '@pwe/print';
import { logEvent } from '../analytics.js';
import { fetchWallPicture } from '../api/fetchWallPicture.js';
import type { ProjectView } from '../api/queries.js';

export async function printProject(
  view: ProjectView,
  { color, dimensions, rounding }: PrintChoices,
  lengthMode: LengthMode,
  accessToken: string | null,
) {
  if (color && accessToken === null) throw new Error('Sign in again to print in color.');
  const wallPictures: Record<string, Uint8Array> = {};
  if (color) {
    const pictures = await Promise.all(view.walls.map((w) => fetchWallPicture(view.project.id, w.id, accessToken!)));
    view.walls.forEach((w, i) => {
      wallPictures[w.id] = pictures[i]!;
    });
  }
  // Loaded on demand: pdf-lib is a sizeable dependency that most visits to
  // this page never need.
  const [{ buildDimensionsPdf, printoutFileName }, { downloadPdf }] = await Promise.all([
    import('@pwe/print'),
    import('./downloadPdf.js'),
  ]);
  const bytes = await buildDimensionsPdf(view.walls, view.posters, view.placementsByWall, lengthMode, {
    wallPictures,
    dimensions,
    rounding,
  });
  await downloadPdf(bytes, printoutFileName(view.project.name, { color, dimensions }));
  logEvent('dimensions_printed', {
    length_mode: lengthMode,
    color: color ? 'yes' : 'no',
    dimensions: dimensions ? 'yes' : 'no',
  });
}
