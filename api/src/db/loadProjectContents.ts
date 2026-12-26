import { META, POSTER_SK_PREFIX, WALL_PHOTO_SK_PREFIX, WALL_SK_PREFIX, type Placement, layoutSk, projectPk } from '@pwe/shared';
import { DEFAULT_LAYOUT, toPoster } from './posters.js';
import type { ProjectContents } from './ProjectContents.js';
import { toProjectRecord, toWall } from './projects.js';
import { queryPartition } from './queryPartition.js';
import { toWallPhotoRecord } from './wallPhotos.js';

/** One paginated read of the whole project partition; null when the project is absent or someone else's. */
export async function loadProjectContents(projectId: string, ownerId: string): Promise<ProjectContents | null> {
  const items = await queryPartition(projectPk(projectId));
  const meta = items.find((item) => item.SK === META);
  if (meta === undefined || meta.ownerId !== ownerId) return null;

  const walls = items.filter((item) => String(item.SK).startsWith(WALL_SK_PREFIX)).map(toWall);
  const itemsBySk = new Map(items.map((item) => [String(item.SK), item]));
  return {
    project: toProjectRecord(meta),
    walls,
    posters: items.filter((item) => String(item.SK).startsWith(POSTER_SK_PREFIX)).map(toPoster),
    placementsByWall: new Map(
      walls.map((wall) => [
        wall.id,
        (itemsBySk.get(layoutSk(wall.id, DEFAULT_LAYOUT))?.placements ?? []) as Placement[],
      ]),
    ),
    wallPhotos: new Map(
      items
        .filter((item) => String(item.SK).startsWith(WALL_PHOTO_SK_PREFIX))
        .map((item) => {
          const photo = toWallPhotoRecord(item);
          return [photo.wallId, photo];
        }),
    ),
  };
}
