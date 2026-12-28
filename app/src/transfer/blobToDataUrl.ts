import { toBase64 } from '../download/toBase64.js';

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return `data:${blob.type};base64,${await toBase64(blob)}`;
}
