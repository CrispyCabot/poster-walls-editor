import { z } from 'zod';
import type { AuthedUser } from '../auth.js';
import { ApiError } from '../errors.js';
import type { AccountDb } from '../limits/AccountDb.js';
import type { Limits } from '../limits/Limits.js';
import type { ImageStore } from './ImageStore.js';
import { UnreadableImageError } from './reencode.js';

const UPLOAD_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;

export const UploadUrlSchema = z.object({ contentType: z.enum(UPLOAD_TYPES) });
export const FinishUploadSchema = z.object({ uploadId: z.uuid() });

const HOUR_MS = 60 * 60 * 1000;

export const incomingKey = (sub: string, uploadId: string) => `incoming/${sub}/${uploadId}`;

export function parseUploadType(body: unknown) {
  const parsed = UploadUrlSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(400, 'unsupported_type', 'Upload a PNG, JPEG, WebP, or GIF.');
  }
  return parsed.data.contentType;
}

/** Signs a size-capped browser upload to `incoming/`, counted against the hourly upload limit. */
export async function signUpload(
  accountDb: AccountDb,
  imageStore: ImageStore,
  user: AuthedUser,
  limits: Limits,
  contentType: string,
) {
  const now = new Date();
  const recent = await accountDb.countUploadsSince(user.sub, new Date(now.getTime() - HOUR_MS));
  if (recent >= limits.uploadsPerHour) {
    throw new ApiError(429, 'rate_limited', `That is ${limits.uploadsPerHour} uploads in the last hour. Try again later.`);
  }

  const uploadId = crypto.randomUUID();
  await accountDb.recordUpload(user.sub, uploadId, now);
  const upload = await imageStore.presignUpload(incomingKey(user.sub, uploadId), contentType, limits.uploadBytes);
  return { uploadId, upload, maxBytes: limits.uploadBytes };
}

/** Re-encodes an arrived upload into the stored WebP at `destination` and removes the original. Returns its size. */
export async function storeUpload(imageStore: ImageStore, source: string, destination: string): Promise<number> {
  const original = await imageStore.read(source);
  if (original === null) {
    throw new ApiError(400, 'upload_missing', 'The upload did not arrive. Try again.');
  }

  let webp: Uint8Array;
  try {
    webp = await imageStore.reencode(original);
  } catch (err) {
    await imageStore.remove(source);
    if (err instanceof UnreadableImageError) throw new ApiError(400, 'unreadable_image', err.message);
    throw err;
  }

  await imageStore.write(destination, webp, 'image/webp');
  await imageStore.remove(source);
  return webp.byteLength;
}
