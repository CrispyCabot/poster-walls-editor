import { CreateProjectSchema, UpdateProjectSchema } from '@pwe/shared';
import type { Hono, MiddlewareHandler } from 'hono';
import type { AuthedEnv } from '../auth.js';
import {
  VersionConflictError,
  createProject,
  deleteProject,
  listProjects,
  loadProject,
  renameProject,
} from '../db/projects.js';
import { ApiError } from '../errors.js';
import { type Guard, limitReached } from '../limits/guard.js';

/** The persistence surface the routes use. Injected so tests need no AWS. */
export interface ProjectDb {
  createProject: typeof createProject;
  listProjects: typeof listProjects;
  loadProject: typeof loadProject;
  renameProject: typeof renameProject;
  deleteProject: typeof deleteProject;
}

export const defaultProjectDb: ProjectDb = {
  createProject,
  listProjects,
  loadProject,
  renameProject,
  deleteProject,
};

export function registerProjectRoutes(
  app: Hono<AuthedEnv>,
  requireAuth: MiddlewareHandler,
  db: ProjectDb,
  guard: Guard,
): void {
  app.get('/projects', requireAuth, async (c) => {
    const { sub } = c.get('user');
    return c.json({ projects: await db.listProjects(sub) });
  });

  app.post('/projects', requireAuth, async (c) => {
    const user = c.get('user');
    const { sub } = user;
    const body = CreateProjectSchema.parse(await c.req.json());

    const [account, existing] = await Promise.all([
      guard.deps.accountDb.accountFor(user),
      db.listProjects(sub),
    ]);
    if (existing.length >= account.limits.projects) {
      throw limitReached(account, account.limits.projects, 'projects', 'Delete one to start another.');
    }

    const project = await db.createProject({
      ownerId: sub,
      name: body.name,
      visibility: body.visibility,
    });
    return c.json({ project }, 201);
  });

  app.get('/projects/:id', requireAuth, async (c) => {
    const { sub } = c.get('user');
    const loaded = await db.loadProject(c.req.param('id'), sub);
    if (loaded === null) throw new ApiError(404, 'not_found', 'Not found');
    return c.json(loaded);
  });

  app.patch('/projects/:id', requireAuth, async (c) => {
    const { sub } = c.get('user');
    const body = UpdateProjectSchema.parse(await c.req.json());
    await guard.editableState(c.get('user'), c.req.param('id'));
    try {
      const project = await db.renameProject(
        c.req.param('id'),
        sub,
        body.name,
        body.visibility,
        body.version,
      );
      return c.json({ project });
    } catch (err) {
      if (err instanceof VersionConflictError) {
        throw new ApiError(409, 'version_conflict', err.message);
      }
      throw err;
    }
  });

  app.delete('/projects/:id', requireAuth, async (c) => {
    const { sub } = c.get('user');
    const wallPhotos = await guard.deps.wallPhotoDb.listWallPhotos(c.req.param('id'));
    const deleted = await db.deleteProject(c.req.param('id'), sub);
    if (!deleted) throw new ApiError(404, 'not_found', 'Not found');
    await guard.releaseProjectImages(c.get('user'), c.req.param('id'), wallPhotos);
    return c.body(null, 204);
  });
}
