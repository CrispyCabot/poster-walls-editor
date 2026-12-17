import type { Hono, MiddlewareHandler } from 'hono';
import { isAdmin } from '../admin/isAdmin.js';
import type { AuthedEnv } from '../auth.js';
import { forgetPublicIndex } from '../db/previews.js';
import { VersionConflictError, findProject, renameProject } from '../db/projects.js';
import { ApiError } from '../errors.js';
import type { AdminDb } from './AdminDb.js';

export const defaultAdminDb: AdminDb = { findProject, renameProject, forgetPublicIndex };

/** Moderation for members of the shared `admin` group. Not exposed to the assistant connector. */
export function registerAdminRoutes(app: Hono<AuthedEnv>, requireAuth: MiddlewareHandler, db: AdminDb): void {
  app.post('/admin/projects/:id/unpublish', requireAuth, async (c) => {
    if (!isAdmin(c.get('user'))) throw new ApiError(403, 'forbidden', 'Only admins can unpublish projects.');
    const project = await db.findProject(c.req.param('id'));
    if (project === null) throw new ApiError(404, 'not_found', 'Not found');
    if (project.visibility === 'private') return c.body(null, 204);
    try {
      // The owner's own visibility change, so the project leaves the GSI1 browse index the same way.
      await db.renameProject(project.id, project.ownerId, project.name, 'private', project.version);
    } catch (err) {
      if (err instanceof VersionConflictError) {
        throw new ApiError(409, 'version_conflict', err.message);
      }
      throw err;
    }
    db.forgetPublicIndex();
    return c.body(null, 204);
  });
}
