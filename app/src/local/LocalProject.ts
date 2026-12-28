import type { Placement, Poster, Visibility, Wall, WallPhoto } from '@pwe/shared';

/** A project kept only in this browser or on this phone, for people who are not signed in. */
export interface LocalProject {
  id: string;
  name: string;
  visibility: Visibility;
  version: number;
  createdAt: string;
  updatedAt: string;
  walls: Wall[];
  posters: Poster[];
  placementsByWall: Record<string, Placement[]>;
  wallPhotos: Record<string, WallPhoto>;
}
