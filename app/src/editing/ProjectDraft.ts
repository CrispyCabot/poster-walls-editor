import type { Placement, Poster, Visibility, Wall } from '@pwe/shared';

/** A project's editable contents, held in the browser while in edit mode. */
export interface ProjectDraft {
  name: string;
  visibility: Visibility;
  version: number;
  walls: Wall[];
  posters: Poster[];
  placementsByWall: Record<string, Placement[]>;
}
