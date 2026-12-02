import { type Poster, ownedImageId } from '@pwe/shared';
import type { AuthedUser } from '../auth.js';
import type { ProjectSummary } from '../db/projects.js';
import { ApiError } from '../errors.js';
import type { Account } from './Account.js';
import type { GuardDeps } from './GuardDeps.js';
import type { ProjectState } from './ProjectState.js';

const ORPHAN_AGE_MS = 60 * 60 * 1000;

const PLAN_NAMES = { free: 'Free', pro: 'Pro' } as const;

/**
 * When an account holds more than its plan allows (a lapsed plan), the newest
 * projects up to the limit stay editable and the rest become read-only.
 */
export function editableProjectIds(projects: ProjectSummary[], limit: number): Set<string> {
  const newestFirst = [...projects].sort(
    (a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
  );
  return new Set(newestFirst.slice(0, limit).map((p) => p.id));
}

function beyond<T extends { id: string }>(items: T[], limit: number): Set<string> {
  return new Set(items.slice(limit).map((i) => i.id));
}

export function limitReached(account: Account, allowed: number, noun: string, remedy: string): ApiError {
  return new ApiError(
    429,
    'limit_reached',
    `The ${PLAN_NAMES[account.plan]} plan allows ${allowed} ${noun}. ${remedy}`,
  );
}

export function readOnly(what: string): ApiError {
  return new ApiError(
    403,
    'read_only',
    `${what} is read-only because the account is over its plan's limits. It can still be viewed and deleted.`,
  );
}

export function imageFile(imageKey: string): string {
  return `i/${imageKey}`;
}

export function createGuard(deps: GuardDeps) {
  async function projectState(user: AuthedUser, projectId: string): Promise<ProjectState | null> {
    const [account, loaded, posters, projects] = await Promise.all([
      deps.accountDb.accountFor(user),
      deps.projectDb.loadProject(projectId, user.sub),
      deps.posterDb.listPosters(projectId, user.sub),
      deps.projectDb.listProjects(user.sub),
    ]);
    if (loaded === null || posters === null) return null;
    const { limits } = account;
    return {
      account,
      walls: loaded.walls,
      posters,
      readOnly: !editableProjectIds(projects, limits.projects).has(projectId),
      readOnlyWallIds: beyond(loaded.walls, limits.wallsPerProject),
      readOnlyPosterIds: beyond(posters, limits.postersPerProject),
    };
  }

  async function editableState(user: AuthedUser, projectId: string): Promise<ProjectState> {
    const state = await projectState(user, projectId);
    if (state === null) throw new ApiError(404, 'not_found', 'Not found');
    if (state.readOnly) throw readOnly('This project');
    return state;
  }

  /** An image a poster may point at: one already in the project, or the caller's own upload for it. */
  async function assertUsableImage(
    user: AuthedUser,
    projectId: string,
    posters: Pick<Poster, 'imageKey'>[],
    imageKey: string | undefined,
  ): Promise<void> {
    if (imageKey === undefined || posters.some((p) => p.imageKey === imageKey)) return;
    const imageId = ownedImageId(imageKey, user.sub);
    const image = imageId === null ? null : await deps.accountDb.getImage(user.sub, imageId);
    if (image === null || image.projectId !== projectId) {
      throw new ApiError(400, 'invalid_image', 'That image was not uploaded to this project.');
    }
  }

  /** Deletes an uploaded image once no poster in its project uses it. Older un-owned keys are left alone. */
  async function releaseImage(
    user: AuthedUser,
    projectId: string,
    imageKey: string | undefined,
    remaining: Pick<Poster, 'imageKey'>[],
  ): Promise<void> {
    if (imageKey === undefined || remaining.some((p) => p.imageKey === imageKey)) return;
    const imageId = ownedImageId(imageKey, user.sub);
    if (imageId === null) return;
    const image = await deps.accountDb.getImage(user.sub, imageId);
    if (image === null || image.projectId !== projectId) return;
    await deps.imageStore.remove(imageFile(imageKey));
    await deps.accountDb.deleteImageRecord(user.sub, imageId);
  }

  /** Uploads that never ended up on a poster would otherwise count against the image limit forever. */
  async function releaseOrphans(user: AuthedUser, projectId: string, posters: Pick<Poster, 'imageKey'>[]) {
    const images = await deps.accountDb.listImages(user.sub);
    const cutoff = Date.now() - ORPHAN_AGE_MS;
    const used = new Set(posters.map((p) => p.imageKey));
    const orphans = images.filter(
      (i) => i.projectId === projectId && !used.has(i.imageKey) && Date.parse(i.createdAt) < cutoff,
    );
    for (const orphan of orphans) {
      await deps.imageStore.remove(imageFile(orphan.imageKey));
      await deps.accountDb.deleteImageRecord(user.sub, orphan.imageId);
    }
    return images.filter((i) => !orphans.includes(i));
  }

  async function releaseProjectImages(user: AuthedUser, projectId: string): Promise<void> {
    const images = await deps.accountDb.listImages(user.sub);
    for (const image of images.filter((i) => i.projectId === projectId)) {
      await deps.imageStore.remove(imageFile(image.imageKey));
      await deps.accountDb.deleteImageRecord(user.sub, image.imageId);
    }
  }

  return {
    deps,
    projectState,
    editableState,
    assertUsableImage,
    releaseImage,
    releaseOrphans,
    releaseProjectImages,
  };
}

export type Guard = ReturnType<typeof createGuard>;
