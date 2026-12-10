import type { InchRounding } from '@pwe/layout-engine';

export interface DimensionsPdfOptions {
  /** JPEG of each wall with its artwork, keyed by wall id, cropped to the wall's edges. */
  wallPictures?: Record<string, Uint8Array>;
  /** Defaults to true. False prints each wall's picture alone, filling the page. */
  dimensions?: boolean;
  /** Lengths are rounded to the nearest 1/rounding inch and written as fractions. Defaults to 16. */
  rounding?: InchRounding;
}
