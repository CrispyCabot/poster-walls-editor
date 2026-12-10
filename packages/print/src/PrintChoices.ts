import type { InchRounding } from '@pwe/layout-engine';

export interface PrintChoices {
  /** Draw the walls from pictures of their artwork instead of numbered boxes. */
  color: boolean;
  /** Include the measurements table; without it each wall is just its picture. */
  dimensions: boolean;
  /** Lengths round to the nearest 1/rounding inch, written as fractions. */
  rounding: InchRounding;
}
