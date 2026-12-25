import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { toBase64 } from './toBase64.js';

const SHARE_CANCELED = 'Share canceled';

/** Android app only: opens the share sheet with the file. Dismissing the sheet is not an error. */
export async function shareBlob(blob: Blob, filename: string): Promise<void> {
  const { uri } = await Filesystem.writeFile({ path: filename, data: await toBase64(blob), directory: Directory.Cache });
  try {
    await Share.share({ title: filename, files: [uri] });
  } catch (err) {
    if (!(err instanceof Error && err.message === SHARE_CANCELED)) throw err;
  }
}
