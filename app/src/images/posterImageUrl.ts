import { getConfig } from '../config.js';
import { isLocalImageKey, localImageUrl } from '../local/localImages.js';
import { offlineImageUrl } from '../offline/offlineStore.js';

/** A picture saved only on this device, else the device's offline copy when there is one, else the image host. */
export function posterImageUrl(imageKey: string): string {
  if (isLocalImageKey(imageKey)) return localImageUrl(imageKey) ?? '';
  return offlineImageUrl(imageKey) ?? `${getConfig().imageBaseUrl}/i/${imageKey}`;
}
