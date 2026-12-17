/** Triggers a browser download of the given bytes. */
export function downloadPdf(bytes: Uint8Array, filename: string): void {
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
