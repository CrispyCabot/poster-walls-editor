import type { PresignedUpload } from './PresignedUpload.js';

/** The S3 surface image routes use. Injected so tests need no AWS. */
export interface ImageStore {
  presignUpload(key: string, contentType: string, maxBytes: number): Promise<PresignedUpload>;
  /** Null when the object does not exist. */
  read(key: string): Promise<Uint8Array | null>;
  write(key: string, body: Uint8Array, contentType: string): Promise<void>;
  remove(key: string): Promise<void>;
  reencode(original: Uint8Array): Promise<Uint8Array>;
}
