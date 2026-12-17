import type { CopyProjectInput, Placement, Poster, Project, Wall } from '@pwe/shared';
import { apiFetch } from '../api/client.js';
import type { DraftApi } from './DraftApi.js';
import type { ProjectDraft } from './ProjectDraft.js';

export function draftApi(projectId: string, token: string): DraftApi {
  const base = `/projects/${projectId}`;
  const send = <T>(path: string, method: string, body?: unknown) =>
    apiFetch<T>(`${base}${path}`, token, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

  return {
    updateProject: async (body) => (await send<{ project: Project }>('', 'PATCH', body)).project.version,
    addWall: async (wall) => (await send<{ wall: Wall }>('/walls', 'POST', wall)).wall,
    updateWall: async (wallId, wall) => (await send<{ wall: Wall }>(`/walls/${wallId}`, 'PUT', wall)).wall,
    removeWall: (wallId) => send<void>(`/walls/${wallId}`, 'DELETE'),
    addPoster: async (poster) => (await send<{ poster: Poster }>('/posters', 'POST', poster)).poster,
    updatePoster: async (posterId, poster) =>
      (await send<{ poster: Poster }>(`/posters/${posterId}`, 'PUT', poster)).poster,
    removePoster: (posterId) => send<void>(`/posters/${posterId}`, 'DELETE'),
    putPlacements: async (wallId, placements: Placement[]) => {
      await send<unknown>(`/walls/${wallId}/placements`, 'PUT', { placements });
    },
  };
}

/** Saves the draft as a new project, leaving the source project as it is. */
export async function copyProject(projectId: string, token: string, draft: ProjectDraft, name: string) {
  const body: CopyProjectInput = {
    name,
    visibility: draft.visibility,
    walls: draft.walls,
    posters: draft.posters,
    placementsByWall: draft.placementsByWall,
  };
  const { project } = await apiFetch<{ project: Project }>(`/projects/${projectId}/copy`, token, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return project;
}

/** Deletes this project's uploads that no saved poster uses and `keep` does not list, so they stop counting against the image limit. */
export function releaseUnusedImages(projectId: string, token: string, keep: string[]) {
  return apiFetch<void>(`/projects/${projectId}/images/release`, token, {
    method: 'POST',
    body: JSON.stringify({ keep }),
  });
}
