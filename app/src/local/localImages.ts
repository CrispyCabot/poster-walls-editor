import { imagesDb } from './localDb.js';

const LOCAL_PREFIX = 'local/';
const WALL_PHOTO_PREFIX = `${LOCAL_PREFIX}wall-photos/`;

const urls = new Map<string, string>();

export const isLocalImageKey = (imageKey: string) => imageKey.startsWith(LOCAL_PREFIX);
const isWallPhotoKey = (imageKey: string) => imageKey.startsWith(WALL_PHOTO_PREFIX);

function remember(key: string, blob: Blob): void {
  if (!urls.has(key)) urls.set(key, URL.createObjectURL(blob));
}

function forget(key: string): void {
  const url = urls.get(key);
  if (url === undefined) return;
  URL.revokeObjectURL(url);
  urls.delete(key);
}

/** Runs before the first render, so pictures saved on this device draw from the first paint. */
export async function loadLocalImages(): Promise<void> {
  for (const { key, blob } of await imagesDb.all()) remember(key, blob);
}

export function localImageUrl(imageKey: string): string | undefined {
  return urls.get(imageKey);
}

/** Another tab may have stored pictures since this one loaded. */
export async function ensureLocalImageUrls(imageKeys: string[]): Promise<void> {
  for (const key of imageKeys.filter((k) => !urls.has(k))) {
    const image = await imagesDb.get(key);
    if (image !== undefined) remember(key, image.blob);
  }
}

export async function storeLocalImage(blob: Blob, kind: 'poster' | 'wallPhoto'): Promise<string> {
  const key = `${kind === 'poster' ? LOCAL_PREFIX : WALL_PHOTO_PREFIX}${crypto.randomUUID()}`;
  await imagesDb.put({ key, blob });
  remember(key, blob);
  return key;
}

export async function localImageBlob(imageKey: string): Promise<Blob> {
  const image = await imagesDb.get(imageKey);
  if (image === undefined) throw new Error('A picture in this project is missing from this device.');
  return image.blob;
}

export async function localPosterImageKeys(): Promise<string[]> {
  return (await imagesDb.keys()).filter((key) => !isWallPhotoKey(key));
}

/** Deletes every stored picture that `used` doesn't list. */
export async function deleteLocalImagesExcept(used: Set<string>): Promise<void> {
  for (const key of (await imagesDb.keys()).filter((k) => !used.has(k))) {
    await imagesDb.delete(key);
    forget(key);
  }
}
