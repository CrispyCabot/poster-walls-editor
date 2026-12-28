import type { Wall } from '@pwe/shared';

/** Draws one wall with its artwork as a JPEG, for the color printout. */
export type WallPictureSource = (wall: Wall) => Promise<Uint8Array>;
