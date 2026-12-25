import { Downloads } from './downloads.js';
import type { SavedFile } from './SavedFile.js';
import { toBase64 } from './toBase64.js';

const SAVE_CANCELED = 'CANCELED';

/** Android app only. Null when the person backs out of the Save dialog shown before Android 10. */
export async function saveToDownloads(blob: Blob, filename: string): Promise<SavedFile | null> {
  try {
    return await Downloads.save({ filename, mimeType: blob.type, data: await toBase64(blob) });
  } catch (err) {
    if ((err as { code?: string }).code === SAVE_CANCELED) return null;
    throw err;
  }
}
