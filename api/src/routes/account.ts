import type { Hono, MiddlewareHandler } from 'hono';
import type { AuthedEnv } from '../auth.js';
import { ApiError } from '../errors.js';
import { editableProjectIds, type Guard } from '../limits/guard.js';

const HOUR_MS = 60 * 60 * 1000;

export function registerAccountRoutes(
  app: Hono<AuthedEnv>,
  requireAuth: MiddlewareHandler,
  guard: Guard,
): void {
  const { accountDb, projectDb } = guard.deps;

  app.get('/account', requireAuth, async (c) => {
    const user = c.get('user');
    const [account, projects, images, uploads] = await Promise.all([
      accountDb.accountFor(user),
      projectDb.listProjects(user.sub),
      accountDb.listImages(user.sub),
      accountDb.countUploadsSince(user.sub, new Date(Date.now() - HOUR_MS)),
    ]);
    const editable = editableProjectIds(projects, account.limits.projects);
    return c.json({
      plan: account.plan,
      limits: account.limits,
      usage: { projects: projects.length, images: images.length, uploadsThisHour: uploads },
      readOnlyProjectIds: projects.filter((p) => !editable.has(p.id)).map((p) => p.id),
    });
  });

  app.get('/projects/:id/access', requireAuth, async (c) => {
    const user = c.get('user');
    const [state, images] = await Promise.all([
      guard.projectState(user, c.req.param('id')),
      accountDb.listImages(user.sub),
    ]);
    if (state === null) throw new ApiError(404, 'not_found', 'Not found');
    return c.json({
      plan: state.account.plan,
      limits: state.account.limits,
      readOnly: state.readOnly,
      readOnlyWallIds: [...state.readOnlyWallIds],
      readOnlyPosterIds: [...state.readOnlyPosterIds],
      usage: { walls: state.walls.length, posters: state.posters.length, images: images.length },
    });
  });
}
