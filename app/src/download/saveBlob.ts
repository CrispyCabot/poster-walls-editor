import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isNativeApp } from '../platform.js';

const SHARE_CANCELED = 'Share canceled';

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

async function shareBlob(blob: Blob, filename: string): Promise<void> {
  const data = toBase64(new Uint8Array(await blob.arrayBuffer()));
  const { uri } = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache });
  try {
    await Share.share({ title: filename, files: [uri] });
  } catch (err) {
    if (!(err instanceof Error && err.message === SHARE_CANCELED)) throw err;
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
