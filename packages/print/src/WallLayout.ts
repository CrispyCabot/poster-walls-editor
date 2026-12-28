import type { Obstruction } from '@pwe/shared';
import type { DrawnPoster } from './DrawnPoster.js';

export interface WallLayout {
  width: number;
  height: number;
  wall: { x: number; y: number; w: number; h: number };
  obstructions: { kind: Obstruction['kind']; x: number; y: number; w: number; h: number }[];
  posters: DrawnPoster[];
}
