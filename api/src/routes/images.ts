import { uploadedImageKey } from '@pwe/shared';
import type { Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import type { AuthedEnv } from '../auth.js';
import { FinishUploadSchema, incomingKey, parseUploadType, signUpload, storeUpload } from '../images/uploads.js';
import { type Guard, imageFile, limitReached } from '../limits/guard.js';

const KeptImagesSchema = z.object({ keep: z.array(z.string().max(200)) });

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
    const contentType = parseUploadType(body);
    const { keep } = KeptImagesSchema.parse(body);

    const state = await guard.editableState(user, projectId);
    const { limits } = state.account;
    const images = await guard.releaseUnused(user, projectId, state.posters, keep);
    if (images.length >= limits.images) {
      throw limitReached(state.account, limits.images, 'uploaded images', 'Delete a poster with an image to upload another.');
    }

    return c.json(await signUpload(accountDb, imageStore, user, limits, contentType));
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

    const imageKey = uploadedImageKey(user.sub, uploadId);
    const bytes = await storeUpload(imageStore, source, imageFile(imageKey));
    await accountDb.putImage(user.sub, {
      imageId: uploadId,
      imageKey,
      projectId,
      bytes,
      createdAt: new Date().toISOString(),
    });
    return c.json({ imageKey }, 201);
  });
}
