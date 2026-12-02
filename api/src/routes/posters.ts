import { CreatePosterSchema, type Placement, PlacementsSchema } from '@pwe/shared';
import type { Hono, MiddlewareHandler } from 'hono';
import type { AuthedEnv } from '../auth.js';
import {
  addPoster,
  getPlacements,
  listPosters,
  putPlacements,
  removePoster,
  updatePoster,
} from '../db/posters.js';
import { ApiError } from '../errors.js';
import { type Guard, limitReached, readOnly } from '../limits/guard.js';

export interface PosterDb {
  addPoster: typeof addPoster;
  listPosters: typeof listPosters;
  removePoster: typeof removePoster;
  updatePoster: typeof updatePoster;
  getPlacements: typeof getPlacements;
  putPlacements: typeof putPlacements;
}

export const defaultPosterDb: PosterDb = {
  addPoster,
  listPosters,
  removePoster,
  updatePoster,
  getPlacements,
  putPlacements,
};

const samePlacement = (a: Placement, b: Placement) =>
  a.posterId === b.posterId && a.centerXIn === b.centerXIn && a.centerYIn === b.centerYIn;

export function registerPosterRoutes(
  app: Hono<AuthedEnv>,
  requireAuth: MiddlewareHandler,
  db: PosterDb,
  guard: Guard,
): void {
  app.get('/projects/:id/posters', requireAuth, async (c) => {
    const { sub } = c.get('user');
    const posters = await db.listPosters(c.req.param('id'), sub);
    if (posters === null) throw new ApiError(404, 'not_found', 'Not found');
    return c.json({ posters });
  });

  app.post('/projects/:id/posters', requireAuth, async (c) => {
    const user = c.get('user');
    const projectId = c.req.param('id');
    const input = CreatePosterSchema.parse(await c.req.json());
    const state = await guard.editableState(user, projectId);
    const allowed = state.account.limits.postersPerProject;
    if (state.posters.length >= allowed) {
      throw limitReached(state.account, allowed, 'posters per project', 'Delete a poster to add another.');
    }
    await guard.assertUsableImage(user, projectId, state.posters, input.imageKey);
    const poster = await db.addPoster(projectId, user.sub, input);
    if (poster === null) throw new ApiError(404, 'not_found', 'Not found');
    return c.json({ poster }, 201);
  });

  app.put('/projects/:id/posters/:posterId', requireAuth, async (c) => {
    const user = c.get('user');
    const projectId = c.req.param('id');
    const posterId = c.req.param('posterId');
    const input = CreatePosterSchema.parse(await c.req.json());
    const state = await guard.editableState(user, projectId);
    if (state.readOnlyPosterIds.has(posterId)) throw readOnly('This poster');
    await guard.assertUsableImage(user, projectId, state.posters, input.imageKey);
    const poster = await db.updatePoster(projectId, user.sub, posterId, input);
    if (poster === null) throw new ApiError(404, 'not_found', 'Not found');
    const before = state.posters.find((p) => p.id === posterId);
    if (before?.imageKey !== input.imageKey) {
      const remaining = state.posters.map((p) => (p.id === posterId ? poster : p));
      await guard.releaseImage(user, projectId, before?.imageKey, remaining);
    }
    return c.json({ poster });
  });

  app.delete('/projects/:id/posters/:posterId', requireAuth, async (c) => {
    const user = c.get('user');
    const projectId = c.req.param('id');
    const posterId = c.req.param('posterId');
    const posters = await db.listPosters(projectId, user.sub);
    if (posters === null) throw new ApiError(404, 'not_found', 'Not found');
    const removed = await db.removePoster(projectId, user.sub, posterId);
    if (!removed) throw new ApiError(404, 'not_found', 'Not found');
    const gone = posters.find((p) => p.id === posterId);
    await guard.releaseImage(user, projectId, gone?.imageKey, posters.filter((p) => p.id !== posterId));
    return c.body(null, 204);
  });

  app.get('/projects/:id/walls/:wallId/placements', requireAuth, async (c) => {
    const { sub } = c.get('user');
    const placements = await db.getPlacements(c.req.param('id'), sub, c.req.param('wallId'));
    if (placements === null) throw new ApiError(404, 'not_found', 'Not found');
    return c.json({ placements });
  });

  app.put('/projects/:id/walls/:wallId/placements', requireAuth, async (c) => {
    const user = c.get('user');
    const projectId = c.req.param('id');
    const wallId = c.req.param('wallId');
    const body = PlacementsSchema.parse(await c.req.json());
    const state = await guard.projectState(user, projectId);
    if (state === null) throw new ApiError(404, 'not_found', 'Not found');
    if (state.readOnly || state.readOnlyWallIds.has(wallId)) {
      const existing = (await db.getPlacements(projectId, user.sub, wallId)) ?? [];
      const onlyRemoves = body.placements.every((p) => existing.some((e) => samePlacement(p, e)));
      if (!onlyRemoves) throw readOnly(state.readOnly ? 'This project' : 'This wall');
    }
    const placements = await db.putPlacements(projectId, user.sub, wallId, body.placements);
    if (placements === null) throw new ApiError(404, 'not_found', 'Not found');
    return c.json({ placements });
  });
}
