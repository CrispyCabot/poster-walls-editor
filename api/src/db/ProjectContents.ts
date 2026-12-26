import type { Placement, Poster, Wall } from '@pwe/shared';
import type { WallPhotoRecord } from '../wallPhotos/WallPhotoRecord.js';
import type { ProjectRecord } from './projects.js';

export interface ProjectContents {
  project: ProjectRecord;
  walls: Wall[];
  posters: Poster[];
  placementsByWall: Map<string, Placement[]>;
  wallPhotos: Map<string, WallPhotoRecord>;
}
