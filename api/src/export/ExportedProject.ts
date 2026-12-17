import type { Visibility } from '@pwe/shared';
import type { ExportedPoster } from './ExportedPoster.js';
import type { ExportedWall } from './ExportedWall.js';

export interface ExportedProject {
  id: string;
  name: string;
  visibility: Visibility;
  createdAt: string;
  updatedAt: string;
  walls: ExportedWall[];
  posters: ExportedPoster[];
}
