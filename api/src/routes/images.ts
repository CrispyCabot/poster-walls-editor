import { uploadedImageKey } from '@pwe/shared';
import type { Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import type { AuthedEnv } from '../auth.js';
import { ApiError } from '../errors.js';
import { UnreadableImageError } from '../images/reencode.js';
import { type Guard, imageFile, limitReached } from '../limits/guard.js';

const UPLOAD_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;

const UploadUrlSchema = z.object({ contentType: z.enum(UPLOAD_TYPES) });
const KeptImagesSchema = z.object({ keep: z.array(z.string().max(200)) });
const FinishUploadSchema = z.object({ uploadId: z.uuid() });

const HOUR_MS = 60 * 60 * 1000;

const incomingKey = (sub: string, uploadId: string) => `incoming/${sub}/${uploadId}`;

/**
 * Two steps: the browser posts the original straight to S3 under `incoming/`
 * (size-capped by the signed policy), then asks for it to be re-encoded into
 * the small WebP that is actually stored and served.
 */
export function registerImageRoutes(
  app: Hono<AuthedEnv>,
  requireAuth: MiddlewareHandler,
  guard: Guard,
): void {
  const { accountDb, imageStore } = guard.deps;

  app.post('/projects/:id/images/upload-url', requireAuth, async (c) => {
    const user = c.get('user');
    const projectId = c.req.param('id');
    const body: unknown = await c.req.json();
    const parsed = UploadUrlSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'unsupported_type', 'Upload a PNG, JPEG, WebP, or GIF.');
    }

    const { keep } = KeptImagesSchema.parse(body);

    const state = await guard.editableState(user, projectId);
    const { limits } = state.account;
    const images = await guard.releaseUnused(user, projectId, state.posters, keep);
    if (images.length >= limits.images) {
      throw limitReached(state.account, limits.images, 'uploaded images', 'Delete a poster with an image to upload another.');
    }

    const now = new Date();
    const recent = await accountDb.countUploadsSince(user.sub, new Date(now.getTime() - HOUR_MS));
    if (recent >= limits.uploadsPerHour) {
      throw new ApiError(429, 'rate_limited', `That is ${limits.uploadsPerHour} uploads in the last hour. Try again later.`);
    }

    const uploadId = crypto.randomUUID();
    await accountDb.recordUpload(user.sub, uploadId, now);
    const upload = await imageStore.presignUpload(
      incomingKey(user.sub, uploadId),
      parsed.data.contentType,
      limits.uploadBytes,
    );
    return c.json({ uploadId, upload, maxBytes: limits.uploadBytes });
  });

  app.post('/projects/:id/images/release', requireAuth, async (c) => {
    const user = c.get('user');
    const projectId = c.req.param('id');
    const { keep } = KeptImagesSchema.parse(await c.req.json());
    const state = await guard.editableState(user, projectId);
    await guard.releaseUnused(user, projectId, state.posters, keep);
    return c.body(null, 204);
  });

  app.post('/projects/:id/images', requireAuth, async (c) => {
    const user = c.get('user');
    const projectId = c.req.param('id');
    const { uploadId } = FinishUploadSchema.parse(await c.req.json());

    const state = await guard.editableState(user, projectId);
    const { limits } = state.account;
    const source = incomingKey(user.sub, uploadId);
    const images = await accountDb.listImages(user.sub);
    if (images.length >= limits.images) {
      await imageStore.remove(source);
      throw limitReached(state.account, limits.images, 'uploaded images', 'Delete a poster with an image to upload another.');
    }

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

    const imageKey = uploadedImageKey(user.sub, uploadId);
    await imageStore.write(imageFile(imageKey), webp, 'image/webp');
    await imageStore.remove(source);
    await accountDb.putImage(user.sub, {
      imageId: uploadId,
      imageKey,
      projectId,
      bytes: webp.byteLength,
      createdAt: new Date().toISOString(),
    });
    return c.json({ imageKey }, 201);
  });
}
