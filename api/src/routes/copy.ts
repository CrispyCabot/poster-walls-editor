import { CopyProjectSchema, ownedImageId, uploadedImageKey } from '@pwe/shared';
import type { Hono, MiddlewareHandler } from 'hono';
import type { AuthedEnv } from '../auth.js';
import { ApiError } from '../errors.js';
import { type Guard, imageFile, limitReached } from '../limits/guard.js';
import type { PosterDb } from './posters.js';
import type { ProjectDb } from './projects.js';
import type { WallDb } from './walls.js';

const invalid = (message: string) => new ApiError(400, 'invalid_copy', message);

/**
 * Creates a new project from an edited copy of the source's walls, posters and placements.
 * The source is left as it was, and its uploaded images are duplicated for the new project.
 */
export function registerCopyRoutes(
  app: Hono<AuthedEnv>,
  requireAuth: MiddlewareHandler,
  db: { projectDb: ProjectDb; wallDb: WallDb; posterDb: PosterDb },
  guard: Guard,
): void {
  const { accountDb, imageStore } = guard.deps;

  app.post('/projects/:id/copy', requireAuth, async (c) => {
    const user = c.get('user');
    const sourceId = c.req.param('id');
    const body = CopyProjectSchema.parse(await c.req.json());
    const source = await guard.projectState(user, sourceId);
    if (source === null) throw new ApiError(404, 'not_found', 'Not found');
    const { account } = source;
    const { limits } = account;

    const projects = await db.projectDb.listProjects(user.sub);
    if (projects.length >= limits.projects) {
      throw limitReached(account, limits.projects, 'projects', 'Delete one to start another.');
    }
    if (body.walls.length > limits.wallsPerProject) {
      const noun = limits.wallsPerProject === 1 ? 'wall per project' : 'walls per project';
      throw limitReached(account, limits.wallsPerProject, noun, 'Remove a wall before saving a new project.');
    }
    if (body.posters.length > limits.postersPerProject) {
      throw limitReached(account, limits.postersPerProject, 'posters per project', 'Remove a poster before saving a new project.');
    }

    const wallRefs = new Set(body.walls.map((w) => w.id));
    const posterRefs = new Set(body.posters.map((p) => p.id));
    for (const [wallRef, placements] of Object.entries(body.placementsByWall)) {
      if (!wallRefs.has(wallRef)) throw invalid('A placement points at a wall that is not in the project.');
      if (placements.some((p) => !posterRefs.has(p.posterId))) {
        throw invalid('A placement points at a poster that is not in the project.');
      }
    }

    const toCopy: string[] = [];
    for (const key of new Set(body.posters.flatMap((p) => (p.imageKey === undefined ? [] : [p.imageKey])))) {
      const inSource = source.posters.some((p) => p.imageKey === key);
      const imageId = ownedImageId(key, user.sub);
      if (imageId === null) {
        if (!inSource) throw new ApiError(400, 'invalid_image', 'That image was not uploaded to this project.');
        continue;
      }
      const image = await accountDb.getImage(user.sub, imageId);
      if (image === null || (!inSource && image.projectId !== sourceId)) {
        throw new ApiError(400, 'invalid_image', 'That image was not uploaded to this project.');
      }
      toCopy.push(key);
    }
    const images = await accountDb.listImages(user.sub);
    if (images.length + toCopy.length > limits.images) {
      throw limitReached(account, limits.images, 'uploaded images', 'Remove a poster image before saving a new project.');
    }

    const project = await db.projectDb.createProject({
      ownerId: user.sub,
      name: body.name,
      visibility: body.visibility,
    });
    const copied: { imageId: string; imageKey: string }[] = [];
    try {
      const keys = new Map<string, string>();
      for (const key of toCopy) {
        const bytes = await imageStore.read(imageFile(key));
        if (bytes === null) throw new ApiError(400, 'image_missing', 'An image on one of the posters is missing.');
        const imageId = crypto.randomUUID();
        const imageKey = uploadedImageKey(user.sub, imageId);
        await imageStore.write(imageFile(imageKey), bytes, 'image/webp');
        copied.push({ imageId, imageKey });
        await accountDb.putImage(user.sub, {
          imageId,
          imageKey,
          projectId: project.id,
          bytes: bytes.byteLength,
          createdAt: new Date().toISOString(),
        });
        keys.set(key, imageKey);
      }

      const walls = new Map<string, string>();
      for (const { id, ...wall } of body.walls) {
        const created = await db.wallDb.addWall(project.id, user.sub, wall);
        if (created === null) throw new ApiError(404, 'not_found', 'Not found');
        walls.set(id, created.id);
      }

      const posters = new Map<string, string>();
      for (const { id, imageKey, ...poster } of body.posters) {
        const mapped = imageKey === undefined ? undefined : (keys.get(imageKey) ?? imageKey);
        const created = await db.posterDb.addPoster(project.id, user.sub, {
          ...poster,
          ...(mapped === undefined ? {} : { imageKey: mapped }),
        });
        if (created === null) throw new ApiError(404, 'not_found', 'Not found');
        posters.set(id, created.id);
      }

      for (const [wallRef, placements] of Object.entries(body.placementsByWall)) {
        if (placements.length === 0) continue;
        await db.posterDb.putPlacements(
          project.id,
          user.sub,
          walls.get(wallRef)!,
          placements.map((p) => ({ ...p, posterId: posters.get(p.posterId)! })),
        );
      }
    } catch (err) {
      await db.projectDb.deleteProject(project.id, user.sub);
      for (const image of copied) {
        await imageStore.remove(imageFile(image.imageKey));
        await accountDb.deleteImageRecord(user.sub, image.imageId);
      }
      throw err;
    }

    return c.json({ project }, 201);
  });
}
