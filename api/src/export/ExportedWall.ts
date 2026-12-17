import type { Placement, Wall } from '@pwe/shared';

export interface ExportedWall extends Wall {
  placements: Placement[];
}
