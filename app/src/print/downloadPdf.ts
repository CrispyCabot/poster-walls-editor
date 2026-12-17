import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isNativeApp } from '../platform.js';

/** Downloads the PDF in a browser; in the Android app, where WebViews ignore downloads, opens the share sheet. */
export async function downloadPdf(bytes: Uint8Array, filename: string): Promise<void> {
  if (isNativeApp) {
    await sharePdf(bytes, filename);
    return;
  }
  // pdf-lib's Uint8Array is typed over ArrayBufferLike, which TS's DOM lib
  // does not accept as a BlobPart even though it works fine at runtime.
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const SHARE_CANCELED = 'Share canceled';

async function sharePdf(bytes: Uint8Array, filename: string): Promise<void> {
  const { uri } = await Filesystem.writeFile({ path: filename, data: toBase64(bytes), directory: Directory.Cache });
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
