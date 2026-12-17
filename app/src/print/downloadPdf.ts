import { saveBlob } from '../download/saveBlob.js';

export async function downloadPdf(bytes: Uint8Array, filename: string): Promise<void> {
  // pdf-lib's Uint8Array is typed over ArrayBufferLike, which TS's DOM lib
  // does not accept as a BlobPart even though it works fine at runtime.
  await saveBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), filename);
}
