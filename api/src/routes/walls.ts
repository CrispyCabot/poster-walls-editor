import { CreateWallSchema } from '@pwe/shared';
import type { Hono, MiddlewareHandler } from 'hono';
import type { AuthedEnv } from '../auth.js';
import { addWall, removeWall, updateWall } from '../db/walls.js';
import { ApiError } from '../errors.js';
import { type Guard, limitReached, readOnly } from '../limits/guard.js';

export interface WallDb {
  addWall: typeof addWall;
  updateWall: typeof updateWall;
  removeWall: typeof removeWall;
}

export const defaultWallDb: WallDb = { addWall, updateWall, removeWall };

export function registerWallRoutes(
  app: Hono<AuthedEnv>,
  requireAuth: MiddlewareHandler,
  db: WallDb,
  guard: Guard,
): void {
  app.post('/projects/:id/walls', requireAuth, async (c) => {
    const user = c.get('user');
    const input = CreateWallSchema.parse(await c.req.json());
    const state = await guard.editableState(user, c.req.param('id'));
    const allowed = state.account.limits.wallsPerProject;
    if (state.walls.length >= allowed) {
      throw limitReached(
        state.account,
        allowed,
        allowed === 1 ? 'wall per project' : 'walls per project',
        'Delete a wall to add another, or start a new project.',
      );
    }
    const wall = await db.addWall(c.req.param('id'), user.sub, input);
    if (wall === null) throw new ApiError(404, 'not_found', 'Not found');
    return c.json({ wall }, 201);
  });

  app.put('/projects/:id/walls/:wallId', requireAuth, async (c) => {
    const user = c.get('user');
    const input = CreateWallSchema.parse(await c.req.json());
    const state = await guard.editableState(user, c.req.param('id'));
    if (state.readOnlyWallIds.has(c.req.param('wallId'))) throw readOnly('This wall');
    const wall = await db.updateWall(c.req.param('id'), user.sub, c.req.param('wallId'), input);
    if (wall === null) throw new ApiError(404, 'not_found', 'Not found');
    return c.json({ wall });
  });

  app.delete('/projects/:id/walls/:wallId', requireAuth, async (c) => {
    const { sub } = c.get('user');
    const removed = await db.removeWall(c.req.param('id'), sub, c.req.param('wallId'));
    if (!removed) throw new ApiError(404, 'not_found', 'Not found');
    await guard.releaseWallPhoto(c.req.param('id'), c.req.param('wallId'));
    return c.body(null, 204);
  });
}
