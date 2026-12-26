import { type Poster, imagePath } from '@pwe/shared';
import type { Hono, MiddlewareHandler } from 'hono';
import type { AuthedEnv } from '../auth.js';
import type { ProjectContents } from '../db/ProjectContents.js';
import { ApiError } from '../errors.js';
import type { AccountExport } from '../export/AccountExport.js';
import type { ExportDeps } from '../export/ExportDeps.js';
import type { ExportedPoster } from '../export/ExportedPoster.js';
import type { ExportedProject } from '../export/ExportedProject.js';
import type { Guard } from '../limits/guard.js';
import { isConnectorToken } from './account.js';

export const EXPORT_VERSION = 2;

const TOO_LARGE =
  'Your account holds more than can be downloaded here. Email support and we will send you a copy of your data.';

function exportPoster({ imageKey, ...poster }: Poster, imageUrl: (key: string) => string): ExportedPoster {
  return imageKey === undefined ? poster : { ...poster, imageUrl: imageUrl(imageKey) };
}

function exportProject(contents: ProjectContents, imageUrl: (key: string) => string): ExportedProject {
  const { project } = contents;
  return {
    id: project.id,
    name: project.name,
    visibility: project.visibility,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    walls: contents.walls.map((wall) => {
      const photo = contents.wallPhotos.get(wall.id);
      return {
        ...wall,
        placements: contents.placementsByWall.get(wall.id)!,
        ...(photo === undefined
          ? {}
          : { finishedPhoto: { url: imageUrl(photo.imageKey), bytes: photo.bytes, uploadedAt: photo.uploadedAt } }),
      };
    }),
    posters: contents.posters.map((poster) => exportPoster(poster, imageUrl)),
  };
}

export function registerExportRoutes(
  app: Hono<AuthedEnv>,
  requireAuth: MiddlewareHandler,
  guard: Guard,
  deps: ExportDeps,
): void {
  const { accountDb, projectDb } = guard.deps;

  app.get('/account/export', requireAuth, async (c) => {
    const user = c.get('user');
    if (isConnectorToken(user)) {
      throw new ApiError(403, 'forbidden', 'Your data can only be downloaded in the Poster Walls app.');
    }
    const settings = deps.settings();
    const imageUrl = (key: string) => `${settings.imageBaseUrl}/i/${imagePath(key)}`;
    const accessToken = c.req.header('Authorization')!.slice('Bearer '.length);

    const [account, projects, images, email] = await Promise.all([
      accountDb.accountFor(user),
      projectDb.listProjects(user.sub),
      accountDb.listImages(user.sub),
      deps.lookupEmail(accessToken),
    ]);
    if (projects.length > settings.maxProjects) throw new ApiError(413, 'export_too_large', TOO_LARGE);

    const newestFirst = [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const owned: ProjectContents[] = [];
    for (const summary of newestFirst) {
      const contents = await deps.db.loadProjectContents(summary.id, user.sub);
      if (contents !== null) owned.push(contents);
    }

    const generatedAt = deps.now().toISOString();
    const document: AccountExport = {
      exportVersion: EXPORT_VERSION,
      generatedAt,
      account: {
        sub: user.sub,
        email,
        plan: account.plan,
        limits: account.limits,
        usage: { projects: owned.length, uploadedImages: images.length },
        billing: account.billing ?? null,
      },
      uploadedImages: images.map((image) => ({
        id: image.imageId,
        url: imageUrl(image.imageKey),
        projectId: image.projectId,
        bytes: image.bytes,
        uploadedAt: image.createdAt,
      })),
      projects: owned.map((contents) => exportProject(contents, imageUrl)),
    };

    const body = JSON.stringify(document);
    if (Buffer.byteLength(body) > settings.maxBytes) throw new ApiError(413, 'export_too_large', TOO_LARGE);
    return c.body(body, 200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="poster-walls-export-${generatedAt.slice(0, 10)}.json"`,
    });
  });
}
