import type { Placement, Poster, Wall, WallPhoto } from '@pwe/shared';

/** A whole project with its pictures, on its way into or out of a file, the device or an account. */
export interface ProjectBundle {
  name: string;
  walls: Wall[];
  posters: Poster[];
  placementsByWall: Record<string, Placement[]>;
  wallPhotos: Record<string, WallPhoto>;
  /** Keyed by the image keys the posters and wall photos use. */
  images: Map<string, Blob>;
}
