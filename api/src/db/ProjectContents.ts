import type { Placement, Poster, Wall } from '@pwe/shared';
import type { ProjectRecord } from './projects.js';

export interface ProjectContents {
  project: ProjectRecord;
  walls: Wall[];
  posters: Poster[];
  placementsByWall: Map<string, Placement[]>;
}
