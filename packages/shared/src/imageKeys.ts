/**
 * Uploaded images are stored at `i/<imageKey>` so CloudFront's `/i/*` behaviour
 * serves them. Keys written before re-encoding existed are bare `<uuid>.<ext>`.
 */
export function uploadedImageKey(ownerId: string, imageId: string): string {
  return `uploads/${ownerId}/${imageId}.webp`;
}

export function wallPhotoImageKey(ownerId: string, photoId: string): string {
  return `uploads/${ownerId}/wall-photos/${photoId}.webp`;
}

/** The image id when `imageKey` is an upload owned by `ownerId`, otherwise null. */
export function ownedImageId(imageKey: string, ownerId: string): string | null {
  const prefix = `uploads/${ownerId}/`;
  if (!imageKey.startsWith(prefix) || !imageKey.endsWith('.webp')) return null;
  const id = imageKey.slice(prefix.length, -'.webp'.length);
  return /^[0-9a-f-]{36}$/.test(id) ? id : null;
}

export function imagePath(imageKey: string): string {
  return imageKey.split('/').map(encodeURIComponent).join('/');
}
