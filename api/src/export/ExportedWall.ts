import type { Placement, Wall } from '@pwe/shared';
import type { ExportedWallPhoto } from './ExportedWallPhoto.js';

export interface ExportedWall extends Wall {
  placements: Placement[];
  finishedPhoto?: ExportedWallPhoto;
}
