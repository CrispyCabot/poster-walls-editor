import type { Placement, Poster, Wall, WallPhoto } from '@pwe/shared';

export interface ProjectView {
  project: { id: string; name: string; visibility: 'private' | 'public'; updatedAt: string };
  walls: Wall[];
  posters: Poster[];
  placementsByWall: Record<string, Placement[]>;
  wallPhotos: Record<string, WallPhoto>;
  isOwner: boolean;
  /** True for a member of the `admin` group viewing a project they don't own. */
  canUnpublish: boolean;
}
