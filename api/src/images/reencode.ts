import sharp from 'sharp';
import { IMAGE_MAX_EDGE_PX } from '../limits/plans.js';

export class UnreadableImageError extends Error {
  constructor() {
    super('That file is not an image we can read.');
    this.name = 'UnreadableImageError';
  }
}

/** Any accepted upload becomes a WebP no larger than IMAGE_MAX_EDGE_PX on its long edge. */
export async function reencodeImage(original: Uint8Array): Promise<Uint8Array> {
  try {
    return await sharp(original, { limitInputPixels: 100_000_000 })
      .rotate()
      .resize({
        width: IMAGE_MAX_EDGE_PX,
        height: IMAGE_MAX_EDGE_PX,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new UnreadableImageError();
  }
}
