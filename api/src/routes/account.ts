import type { Hono, MiddlewareHandler } from 'hono';
import type { RequestAccountDeletion } from '../account/requestAccountDeletion.js';
import type { AuthedEnv, AuthedUser } from '../auth.js';
import { ApiError } from '../errors.js';
import { editableProjectIds, type Guard } from '../limits/guard.js';

const HOUR_MS = 60 * 60 * 1000;

const DELETION_FAILED =
  "Your account couldn't be deleted right now. Nothing was removed from your sign-in; try again in a few minutes.";

function isConnectorToken(user: AuthedUser): boolean {
  const connectorClientId = process.env.MCP_CLIENT_ID;
  return connectorClientId !== undefined && connectorClientId !== '' && user.clientId === connectorClientId;
}

export function registerAccountRoutes(
  app: Hono<AuthedEnv>,
  requireAuth: MiddlewareHandler,
  guard: Guard,
  requestDeletion: RequestAccountDeletion,
): void {
  const { accountDb, projectDb } = guard.deps;

  app.delete('/account', requireAuth, async (c) => {
    const user = c.get('user');
    if (isConnectorToken(user)) {
      throw new ApiError(403, 'forbidden', 'Accounts can only be deleted in the Poster Walls app.');
    }
    let deleted = false;
    try {
      const result = await requestDeletion(user.sub);
      deleted = result.deleted;
      if (!deleted) console.error(JSON.stringify({ msg: 'account not deleted', failed: result.failed }));
    } catch (err) {
      console.error('account deletion request failed', err);
    }
    if (!deleted) throw new ApiError(503, 'deletion_failed', DELETION_FAILED);
    return c.body(null, 204);
  });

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
      billing: account.billing ?? null,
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
