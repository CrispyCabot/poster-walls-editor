export interface DimensionsPdfOptions {
  /** JPEG of each wall with its artwork, keyed by wall id, cropped to the wall's edges. */
  wallPictures?: Record<string, Uint8Array>;
}
