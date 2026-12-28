import type { Poster } from '@pwe/shared';

export interface DrawnPoster {
  poster: Poster;
  x: number;
  y: number;
  w: number;
  h: number;
  art: { x: number; y: number; w: number; h: number };
}
