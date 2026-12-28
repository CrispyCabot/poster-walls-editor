import {
  CreatePosterSchema,
  CreateWallSchema,
  PLAN_LIMITS,
  PlacementsSchema,
  type ProjectPreview,
  type WallPhoto,
} from '@pwe/shared';
import { ApiError } from '../api/client.js';
import type { ProjectAccess } from '../api/ProjectAccess.js';
import type { ProjectView } from '../api/ProjectView.js';
import type { DraftApi } from '../editing/DraftApi.js';
import type { ProjectDraft } from '../editing/ProjectDraft.js';
import type { ProjectBundle } from '../transfer/ProjectBundle.js';
import { encodeLocalImage } from './encodeLocalImage.js';
import type { LocalProject } from './LocalProject.js';
import { projectsDb } from './localDb.js';
import {
  deleteLocalImagesExcept,
  ensureLocalImageUrls,
  localImageBlob,
  localPosterImageKeys,
  storeLocalImage,
} from './localImages.js';

/** People without an account get the Free plan's limits on their device. */
export const LOCAL_LIMITS = PLAN_LIMITS.free;

const LOCAL_ID_PREFIX = 'local-';

export const isLocalProjectId = (projectId: string) => projectId.startsWith(LOCAL_ID_PREFIX);

const newLocalProjectId = () => `${LOCAL_ID_PREFIX}${crypto.randomUUID()}`;

function limitReached(allowed: number, noun: string, remedy: string): ApiError {
  return new ApiError(429, 'limit_reached', `The Free plan allows ${allowed} ${noun}. ${remedy}`);
}

const wallNoun = () => (LOCAL_LIMITS.wallsPerProject === 1 ? 'wall per project' : 'walls per project');

function posterImageKeys(project: Pick<LocalProject, 'posters'>): string[] {
  return project.posters.flatMap((p) => (p.imageKey === undefined ? [] : [p.imageKey]));
}

function imageKeysOf(project: LocalProject): string[] {
  return [...posterImageKeys(project), ...Object.values(project.wallPhotos).map((photo) => photo.imageKey)];
}

export async function listLocalProjects(): Promise<LocalProject[]> {
  return (await projectsDb.all()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

async function loadLocalProject(projectId: string): Promise<LocalProject> {
  const project = await projectsDb.get(projectId);
  if (project === undefined) throw new Error('Not found');
  return project;
}

async function write(project: LocalProject): Promise<void> {
  await projectsDb.put({ ...project, updatedAt: new Date().toISOString() });
}

async function update(projectId: string, change: (project: LocalProject) => LocalProject): Promise<LocalProject> {
  const next = change(await loadLocalProject(projectId));
  await write(next);
  return next;
}

async function assertRoomForProject(): Promise<void> {
  if ((await projectsDb.all()).length >= LOCAL_LIMITS.projects) {
    throw limitReached(LOCAL_LIMITS.projects, 'projects', 'Delete one to start another.');
  }
}

function blankProject(name: string): LocalProject {
  const now = new Date().toISOString();
  return {
    id: newLocalProjectId(),
    name,
    visibility: 'private',
    version: 0,
    createdAt: now,
    updatedAt: now,
    walls: [],
    posters: [],
    placementsByWall: {},
    wallPhotos: {},
  };
}

export async function createLocalProject(name: string): Promise<LocalProject> {
  await assertRoomForProject();
  const project = blankProject(name);
  await write(project);
  return project;
}

/** Deletes stored pictures that no project on this device uses and `keep` doesn't list, as the API does for unsaved uploads. */
export async function releaseLocalImages(keep: string[]): Promise<void> {
  const used = new Set([...(await listLocalProjects()).flatMap(imageKeysOf), ...keep]);
  await deleteLocalImagesExcept(used);
}

export async function deleteLocalProject(projectId: string): Promise<void> {
  await projectsDb.delete(projectId);
  await releaseLocalImages([]);
}

export async function localProjectView(projectId: string): Promise<ProjectView> {
  const project = await loadLocalProject(projectId);
  await ensureLocalImageUrls(imageKeysOf(project));
  return {
    project: { id: project.id, name: project.name, visibility: project.visibility, updatedAt: project.updatedAt },
    walls: project.walls,
    posters: project.posters,
    placementsByWall: project.placementsByWall,
    wallPhotos: project.wallPhotos,
    isOwner: true,
    canUnpublish: false,
  };
}

export async function localProjectVersion(projectId: string): Promise<number> {
  return (await loadLocalProject(projectId)).version;
}

export async function localProjectPreviews(): Promise<ProjectPreview[]> {
  const projects = await listLocalProjects();
  await ensureLocalImageUrls(projects.flatMap(imageKeysOf));
  return projects.map((p) => {
    const wall = p.walls[0] ?? null;
    return {
      id: p.id,
      name: p.name,
      visibility: p.visibility,
      updatedAt: p.updatedAt,
      wall,
      posters: p.posters,
      placements: wall === null ? [] : (p.placementsByWall[wall.id] ?? []),
    };
  });
}

export async function localUsage(): Promise<{ projects: number; images: number }> {
  return { projects: (await projectsDb.all()).length, images: (await localPosterImageKeys()).length };
}

export async function localProjectAccess(projectId: string): Promise<ProjectAccess> {
  const project = await loadLocalProject(projectId);
  return {
    plan: 'free',
    limits: LOCAL_LIMITS,
    readOnly: false,
    readOnlyWallIds: [],
    readOnlyPosterIds: [],
    usage: { walls: project.walls.length, posters: project.posters.length, images: (await localPosterImageKeys()).length },
  };
}

export function localDraftApi(projectId: string): DraftApi {
  return {
    updateProject: async ({ name, visibility, version }) => {
      const project = await loadLocalProject(projectId);
      if (project.version !== version) {
        throw new ApiError(409, 'version_conflict', 'This project was changed in another tab. Reload to see the latest.');
      }
      await write({ ...project, name, visibility, version: version + 1 });
      return version + 1;
    },
    addWall: async (input) => {
      const wall = { id: crypto.randomUUID(), ...CreateWallSchema.parse(input) };
      await update(projectId, (p) => {
        if (p.walls.length >= LOCAL_LIMITS.wallsPerProject) {
          throw limitReached(LOCAL_LIMITS.wallsPerProject, wallNoun(), 'Delete a wall to add another, or start a new project.');
        }
        return { ...p, walls: [...p.walls, wall], placementsByWall: { ...p.placementsByWall, [wall.id]: [] } };
      });
      return wall;
    },
    updateWall: async (wallId, input) => {
      const wall = { id: wallId, ...CreateWallSchema.parse(input) };
      await update(projectId, (p) => ({ ...p, walls: p.walls.map((w) => (w.id === wallId ? wall : w)) }));
      return wall;
    },
    removeWall: async (wallId) => {
      await update(projectId, (p) => {
        const { [wallId]: _placements, ...placementsByWall } = p.placementsByWall;
        const { [wallId]: _photo, ...wallPhotos } = p.wallPhotos;
        return { ...p, walls: p.walls.filter((w) => w.id !== wallId), placementsByWall, wallPhotos };
      });
    },
    addPoster: async (input) => {
      const poster = { id: crypto.randomUUID(), ...CreatePosterSchema.parse(input) };
      await update(projectId, (p) => {
        if (p.posters.length >= LOCAL_LIMITS.postersPerProject) {
          throw limitReached(LOCAL_LIMITS.postersPerProject, 'posters per project', 'Delete a poster to add another.');
        }
        return { ...p, posters: [...p.posters, poster] };
      });
      return poster;
    },
    updatePoster: async (posterId, input) => {
      const poster = { id: posterId, ...CreatePosterSchema.parse(input) };
      await update(projectId, (p) => ({ ...p, posters: p.posters.map((x) => (x.id === posterId ? poster : x)) }));
      return poster;
    },
    removePoster: async (posterId) => {
      await update(projectId, (p) => ({
        ...p,
        posters: p.posters.filter((x) => x.id !== posterId),
        placementsByWall: Object.fromEntries(
          Object.entries(p.placementsByWall).map(([wallId, placements]) => [wallId, placements.filter((x) => x.posterId !== posterId)]),
        ),
      }));
    },
    putPlacements: async (wallId, placements) => {
      const parsed = PlacementsSchema.parse({ placements }).placements;
      await update(projectId, (p) => ({ ...p, placementsByWall: { ...p.placementsByWall, [wallId]: parsed } }));
    },
  };
}

function assertFitsProject(walls: number, posters: number, remedy: string): void {
  if (walls > LOCAL_LIMITS.wallsPerProject) throw limitReached(LOCAL_LIMITS.wallsPerProject, wallNoun(), remedy);
  if (posters > LOCAL_LIMITS.postersPerProject) {
    throw limitReached(LOCAL_LIMITS.postersPerProject, 'posters per project', remedy);
  }
}

/** Saves the draft as a new project on this device. Pictures are shared across local projects, so none are copied. */
export async function copyLocalProject(draft: ProjectDraft, name: string): Promise<LocalProject> {
  await assertRoomForProject();
  assertFitsProject(draft.walls.length, draft.posters.length, 'Remove some before saving a new project.');
  const project: LocalProject = {
    ...blankProject(name),
    walls: draft.walls,
    posters: draft.posters,
    placementsByWall: draft.placementsByWall,
  };
  await write(project);
  return project;
}

/** Stores a picture picked during an edit. `keep` lists the pictures the open edit uses. */
export async function uploadLocalImage(file: File, keep: string[]): Promise<string> {
  await releaseLocalImages(keep);
  if ((await localPosterImageKeys()).length >= LOCAL_LIMITS.images) {
    throw limitReached(LOCAL_LIMITS.images, 'uploaded images', 'Delete a poster with an image to upload another.');
  }
  return storeLocalImage(await encodeLocalImage(file, LOCAL_LIMITS.uploadBytes), 'poster');
}

export async function setLocalWallPhoto(projectId: string, wallId: string, file: File): Promise<WallPhoto> {
  const imageKey = await storeLocalImage(await encodeLocalImage(file, LOCAL_LIMITS.uploadBytes), 'wallPhoto');
  const photo = { imageKey, uploadedAt: new Date().toISOString() };
  await update(projectId, (p) => ({ ...p, wallPhotos: { ...p.wallPhotos, [wallId]: photo } }));
  await releaseLocalImages([]);
  return photo;
}

export async function removeLocalWallPhoto(projectId: string, wallId: string): Promise<void> {
  await update(projectId, (p) => {
    const { [wallId]: _gone, ...wallPhotos } = p.wallPhotos;
    return { ...p, wallPhotos };
  });
  await releaseLocalImages([]);
}

export async function localProjectBundle(projectId: string): Promise<ProjectBundle> {
  const project = await loadLocalProject(projectId);
  const images = new Map<string, Blob>();
  for (const key of new Set(imageKeysOf(project))) images.set(key, await localImageBlob(key));
  return {
    name: project.name,
    walls: project.walls,
    posters: project.posters,
    placementsByWall: project.placementsByWall,
    wallPhotos: project.wallPhotos,
    images,
  };
}

/** Adds a project from an exported file to this device, held to the Free plan's limits. */
export async function importLocalBundle(bundle: ProjectBundle): Promise<LocalProject> {
  await assertRoomForProject();
  const remedy = 'Make an account and go Pro to bring in bigger projects.';
  assertFitsProject(bundle.walls.length, bundle.posters.length, remedy);
  const newPosterImages = new Set(posterImageKeys(bundle));
  if ((await localPosterImageKeys()).length + newPosterImages.size > LOCAL_LIMITS.images) {
    throw limitReached(LOCAL_LIMITS.images, 'uploaded images', `This file has ${newPosterImages.size}. ${remedy}`);
  }

  const keys = new Map<string, string>();
  for (const key of newPosterImages) keys.set(key, await storeLocalImage(bundle.images.get(key)!, 'poster'));
  const wallPhotos: Record<string, WallPhoto> = {};
  for (const [wallId, photo] of Object.entries(bundle.wallPhotos)) {
    wallPhotos[wallId] = { ...photo, imageKey: await storeLocalImage(bundle.images.get(photo.imageKey)!, 'wallPhoto') };
  }

  const project: LocalProject = {
    ...blankProject(bundle.name),
    walls: bundle.walls,
    posters: bundle.posters.map((p) => (p.imageKey === undefined ? p : { ...p, imageKey: keys.get(p.imageKey)! })),
    placementsByWall: bundle.placementsByWall,
    wallPhotos,
  };
  await write(project);
  return project;
}
