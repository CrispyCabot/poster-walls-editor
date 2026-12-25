import { isNativeApp } from '../platform.js';
import { shareBlob } from './shareBlob.js';

/** Downloads the file in a browser; in the Android app, where WebViews ignore downloads, opens the share sheet. */
export async function saveBlob(blob: Blob, filename: string): Promise<void> {
  if (isNativeApp) {
    await shareBlob(blob, filename);
    return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
