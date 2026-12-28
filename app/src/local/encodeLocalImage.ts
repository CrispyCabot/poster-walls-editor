import { IMAGE_MAX_EDGE_PX } from '@pwe/shared';
import { megabytes } from '../api/planLabels.js';

export const UPLOAD_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const WEBP_QUALITY = 0.82;

/** The same treatment the API gives an upload: a WebP no larger than IMAGE_MAX_EDGE_PX on its long edge. */
export async function encodeLocalImage(file: Blob, maxBytes: number): Promise<Blob> {
  if (!UPLOAD_TYPES.includes(file.type)) throw new Error('Pictures can be PNG, JPEG, WebP or GIF.');
  if (file.size > maxBytes) throw new Error(`Images can be up to ${megabytes(maxBytes)}.`);
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, IMAGE_MAX_EDGE_PX / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob === null ? reject(new Error('That file is not an image we can read.')) : resolve(blob)), 'image/webp', WEBP_QUALITY),
  );
}
