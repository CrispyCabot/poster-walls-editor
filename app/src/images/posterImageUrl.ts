import { getConfig } from '../config.js';
import { offlineImageUrl } from '../offline/offlineStore.js';

/** The device's saved copy when there is one, so the app shows pictures offline. */
export function posterImageUrl(imageKey: string): string {
  return offlineImageUrl(imageKey) ?? `${getConfig().imageBaseUrl}/i/${imageKey}`;
}
