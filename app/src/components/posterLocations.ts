import type { Placement } from '@pwe/shared';
import type { PosterLocation } from './PosterLocation.js';

export function findPosterLocations(
  walls: readonly { id: string; name: string }[],
  placementsByWall: Readonly<Record<string, readonly Placement[]>>,
): Map<string, PosterLocation[]> {
  const locations = new Map<string, PosterLocation[]>();
  for (const wall of walls) {
    for (const placement of placementsByWall[wall.id] ?? []) {
      const location: PosterLocation = {
        wallId: wall.id,
        wallName: wall.name,
        centerXIn: placement.centerXIn,
        centerYIn: placement.centerYIn,
      };
      const existing = locations.get(placement.posterId);
      if (existing === undefined) locations.set(placement.posterId, [location]);
      else existing.push(location);
    }
  }
  return locations;
}
