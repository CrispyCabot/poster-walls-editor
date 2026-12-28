import type { Project } from '@pwe/shared';
import { apiFetch } from '../api/client.js';
import type { ProjectView } from '../api/ProjectView.js';
import { uploadProjectImage, uploadWallPhoto } from '../api/uploads.js';
import { saveDraft } from '../editing/draft.js';
import type { ProjectDraft } from '../editing/ProjectDraft.js';
import { draftApi } from '../editing/serverDraftApi.js';
import { readAccountImage } from './accountImages.js';
import type { ProjectBundle } from './ProjectBundle.js';

export async function accountProjectBundle(view: ProjectView): Promise<ProjectBundle> {
  const keys = new Set([
    ...view.posters.flatMap((p) => (p.imageKey === undefined ? [] : [p.imageKey])),
    ...Object.values(view.wallPhotos).map((photo) => photo.imageKey),
  ]);
  const images = new Map<string, Blob>();
  for (const key of keys) images.set(key, await readAccountImage(key));
  return {
    name: view.project.name,
    walls: view.walls,
    posters: view.posters,
    placementsByWall: view.placementsByWall,
    wallPhotos: view.wallPhotos,
    images,
  };
}

const asFile = (blob: Blob) => new File([blob], 'picture', { type: blob.type });

/** Makes a new private project in the account from the bundle. Anything it made is deleted again if a step fails. */
export async function importBundleToAccount(bundle: ProjectBundle, token: string): Promise<Project> {
  const { project } = await apiFetch<{ project: Project }>('/projects', token, {
    method: 'POST',
    body: JSON.stringify({ name: bundle.name }),
  });
  try {
    const keys = new Map<string, string>();
    for (const poster of bundle.posters) {
      if (poster.imageKey === undefined || keys.has(poster.imageKey)) continue;
      const uploaded = await uploadProjectImage(project.id, token, asFile(bundle.images.get(poster.imageKey)!), [...keys.values()]);
      keys.set(poster.imageKey, uploaded);
    }

    const empty: ProjectDraft = {
      name: project.name,
      visibility: project.visibility,
      version: project.version,
      walls: [],
      posters: [],
      placementsByWall: {},
    };
    const draft: ProjectDraft = {
      ...empty,
      walls: bundle.walls,
      posters: bundle.posters.map((p) => (p.imageKey === undefined ? p : { ...p, imageKey: keys.get(p.imageKey)! })),
      placementsByWall: bundle.placementsByWall,
    };
    const result = await saveDraft(empty, draft, draftApi(project.id, token));
    if (result.error !== undefined) throw result.error;

    // Saving keeps the walls in order and swaps each one's id for the account's.
    for (const [index, wall] of bundle.walls.entries()) {
      const photo = bundle.wallPhotos[wall.id];
      if (photo === undefined) continue;
      await uploadWallPhoto(project.id, result.draft.walls[index]!.id, token, asFile(bundle.images.get(photo.imageKey)!));
    }
    return project;
  } catch (err) {
    await apiFetch<void>(`/projects/${project.id}`, token, { method: 'DELETE' });
    throw err;
  }
}
