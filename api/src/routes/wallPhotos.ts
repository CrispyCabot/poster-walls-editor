import { wallPhotoImageKey } from '@pwe/shared';
import type { Hono, MiddlewareHandler } from 'hono';
import type { AuthedEnv, AuthedUser } from '../auth.js';
import { deleteWallPhoto, getWallPhoto, listWallPhotos, putWallPhoto, toWallPhoto } from '../db/wallPhotos.js';
import { ApiError } from '../errors.js';
import { FinishUploadSchema, incomingKey, parseUploadType, signUpload, storeUpload } from '../images/uploads.js';
import { type Guard, imageFile, readOnly } from '../limits/guard.js';
import type { WallPhotoDb } from '../wallPhotos/WallPhotoDb.js';

export const defaultWallPhotoDb: WallPhotoDb = { getWallPhoto, putWallPhoto, deleteWallPhoto, listWallPhotos };

/**
 * One photo of the finished wall per wall, uploaded like a poster image but
 * kept apart from the uploaded image limit and from edit-mode drafts.
 */
export function registerWallPhotoRoutes(app: Hono<AuthedEnv>, requireAuth: MiddlewareHandler, guard: Guard): void {
  const { accountDb, imageStore, wallPhotoDb } = guard.deps;

  async function editableWall(user: AuthedUser, projectId: string, wallId: string) {
    const state = await guard.editableState(user, projectId);
    if (!state.walls.some((w) => w.id === wallId)) throw new ApiError(404, 'not_found', 'Not found');
    if (state.readOnlyWallIds.has(wallId)) throw readOnly('This wall');
    return state;
  }

  app.post('/projects/:id/walls/:wallId/photo/upload-url', requireAuth, async (c) => {
    const user = c.get('user');
    const contentType = parseUploadType(await c.req.json());
    const state = await editableWall(user, c.req.param('id'), c.req.param('wallId'));
    return c.json(await signUpload(accountDb, imageStore, user, state.account.limits, contentType));
  });

  app.put('/projects/:id/walls/:wallId/photo', requireAuth, async (c) => {
    const user = c.get('user');
    const projectId = c.req.param('id');
    const wallId = c.req.param('wallId');
    const { uploadId } = FinishUploadSchema.parse(await c.req.json());
    await editableWall(user, projectId, wallId);

    const imageKey = wallPhotoImageKey(user.sub, uploadId);
    const bytes = await storeUpload(imageStore, incomingKey(user.sub, uploadId), imageFile(imageKey));
    const previous = await wallPhotoDb.getWallPhoto(projectId, wallId);
    const photo = { wallId, imageKey, bytes, uploadedAt: new Date().toISOString() };
    await wallPhotoDb.putWallPhoto(projectId, photo);
    if (previous !== null) await imageStore.remove(imageFile(previous.imageKey));
    return c.json({ photo: toWallPhoto(photo) });
  });

  /** Allowed on read-only projects and walls too, like every delete. */
  app.delete('/projects/:id/walls/:wallId/photo', requireAuth, async (c) => {
    const projectId = c.req.param('id');
    const state = await guard.projectState(c.get('user'), projectId);
    if (state === null || !(await guard.releaseWallPhoto(projectId, c.req.param('wallId')))) {
      throw new ApiError(404, 'not_found', 'Not found');
    }
    return c.body(null, 204);
  });
}
