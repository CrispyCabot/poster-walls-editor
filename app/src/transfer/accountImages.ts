import { CapacitorHttp } from '@capacitor/core';
import { imagePath } from '@pwe/shared';
import { getConfig } from '../config.js';
import { isNativeApp } from '../platform.js';

const TYPE_BY_EXTENSION: Record<string, string> = {
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
};

const typeOf = (imageKey: string) => TYPE_BY_EXTENSION[imageKey.slice(imageKey.lastIndexOf('.') + 1).toLowerCase()]!;

/** An account's picture as bytes. The app's WebView origin differs from the image host, so it reads through native HTTP. */
export async function readAccountImage(imageKey: string): Promise<Blob> {
  const url = `${getConfig().imageBaseUrl}/i/${imagePath(imageKey)}`;
  if (isNativeApp) {
    const res = await CapacitorHttp.get({ url, responseType: 'blob' });
    if (res.status !== 200) throw new Error(`Could not read a picture (status ${res.status}).`);
    const bytes = Uint8Array.from(atob(res.data as string), (c) => c.charCodeAt(0));
    return new Blob([bytes], { type: typeOf(imageKey) });
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not read a picture (status ${res.status}).`);
  return res.blob();
}
