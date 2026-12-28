import type {
  CreatePosterInput,
  CreateWallInput,
  FeedbackRequest,
  Placement,
  Poster,
  Project,
  ProjectPreview,
  Wall,
  WallPhoto,
} from '@pwe/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { logEvent } from '../analytics.js';
import { useAuth } from '../auth/AuthProvider.js';
import { getConfig } from '../config.js';
import type { AccountSummary } from './AccountSummary.js';
import { apiErrorFrom, apiFetch } from './client.js';
import type { ProjectAccess } from './ProjectAccess.js';
import type { ProjectView } from './ProjectView.js';
import {
  deleteLocalProject,
  isLocalProjectId,
  localProjectAccess,
  localProjectVersion,
  localProjectView,
  removeLocalWallPhoto,
  setLocalWallPhoto,
  uploadLocalImage,
} from '../local/localProjects.js';
import { forgetProject } from '../offline/offlineStore.js';
import { uploadProjectImage, uploadWallPhoto } from './uploads.js';
import { isNativeApp } from '../platform.js';

export const localQueryKeys = {
  all: ['local'] as const,
  previews: ['local', 'previews'] as const,
  usage: ['local', 'usage'] as const,
};

export const queryKeys = {
  account: ['account'] as const,
  projects: ['projects'] as const,
  project: (id: string) => ['projects', id] as const,
  /** Matches both the 'anon' and 'auth' variants of useProjectView's key. */
  projectView: (id: string) => ['projects', id, 'view'] as const,
  projectAccess: (id: string) => ['projects', id, 'access'] as const,
};

export interface ProjectSummary {
  id: string;
  name: string;
  visibility: Project['visibility'];
  updatedAt: string;
}

/**
 * The access token, or null while the session is still being restored.
 *
 * This must never throw. On a page refresh the auth provider starts with no
 * token and resolves asynchronously, so a hook that threw here took the whole
 * route down before the session had a chance to load — which is what made a
 * refresh inside a project render a blank screen. Queries stay disabled until
 * a token exists.
 */
function useToken(): string | null {
  return useAuth().accessToken;
}

/** Mutations only run from a user action, so a missing token is a real fault. */
function required(token: string | null): string {
  if (token === null) throw new Error('Not signed in');
  return token;
}

export function useProjects() {
  const token = useToken();
  return useQuery({
    queryKey: queryKeys.projects,
    enabled: token !== null,
    queryFn: () => apiFetch<{ projects: ProjectSummary[] }>('/projects', token!),
  });
}

export function useProject(id: string) {
  const token = useToken();
  const local = isLocalProjectId(id);
  return useQuery({
    queryKey: queryKeys.project(id),
    enabled: local || (token !== null && id !== ''),
    networkMode: local ? 'always' : 'online',
    queryFn: async () =>
      local
        ? { version: await localProjectVersion(id) }
        : (await apiFetch<{ project: Project }>(`/projects/${id}`, token!)).project,
  });
}

export function useCreateProject() {
  const token = useToken();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      apiFetch<{ project: Project }>('/projects', required(token), {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => {
      logEvent('project_created', {});
      void qc.invalidateQueries({ queryKey: queryKeys.projects });
      void qc.invalidateQueries({ queryKey: queryKeys.account });
    },
  });
}

export function useDeleteProject() {
  const token = useToken();
  const qc = useQueryClient();
  return useMutation({
    // Projects on this device can be deleted offline.
    networkMode: 'always',
    mutationFn: (id: string) =>
      isLocalProjectId(id) ? deleteLocalProject(id) : apiFetch<void>(`/projects/${id}`, required(token), { method: 'DELETE' }),
    onSuccess: (_, id) => {
      if (isNativeApp && !isLocalProjectId(id)) void forgetProject(id);
      void qc.invalidateQueries({ queryKey: queryKeys.projects });
      void qc.invalidateQueries({ queryKey: queryKeys.account });
      void qc.invalidateQueries({ queryKey: localQueryKeys.all });
    },
  });
}

export function useAddWall(projectId: string) {
  const token = useToken();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (wall: CreateWallInput) =>
      apiFetch<{ wall: Wall }>(`/projects/${projectId}/walls`, required(token), {
        method: 'POST',
        body: JSON.stringify(wall),
      }),
    onSuccess: () => {
      logEvent('wall_added', {});
      void qc.invalidateQueries({ queryKey: queryKeys.project(projectId) });
      void qc.invalidateQueries({ queryKey: queryKeys.projectView(projectId) });
    },
  });
}

export function useUpdateWall(projectId: string) {
  const token = useToken();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ wallId, wall }: { wallId: string; wall: CreateWallInput }) =>
      apiFetch<{ wall: Wall }>(`/projects/${projectId}/walls/${wallId}`, required(token), {
        method: 'PUT',
        body: JSON.stringify(wall),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.project(projectId) });
      void qc.invalidateQueries({ queryKey: queryKeys.projectView(projectId) });
    },
  });
}

export function useRemoveWall(projectId: string) {
  const token = useToken();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (wallId: string) =>
      apiFetch<void>(`/projects/${projectId}/walls/${wallId}`, required(token), {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.project(projectId) });
      void qc.invalidateQueries({ queryKey: queryKeys.projectView(projectId) });
    },
  });
}

// --- posters ---------------------------------------------------------------

export function usePosters(projectId: string) {
  const token = useToken();
  return useQuery({
    queryKey: ['projects', projectId, 'posters'] as const,
    enabled: token !== null && projectId !== '',
    queryFn: () =>
      apiFetch<{ posters: Poster[] }>(`/projects/${projectId}/posters`, token!),
  });
}

export function useAddPoster(projectId: string) {
  const token = useToken();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (poster: CreatePosterInput) =>
      apiFetch<{ poster: Poster }>(`/projects/${projectId}/posters`, required(token), {
        method: 'POST',
        body: JSON.stringify(poster),
      }),
    onSuccess: (_data, poster) => {
      logEvent('poster_added', {
        poster_shape: poster.shape ?? 'rect',
        has_image: poster.imageKey === undefined ? 'no' : 'yes',
      });
      void qc.invalidateQueries({ queryKey: ['projects', projectId, 'posters'] });
      void qc.invalidateQueries({ queryKey: queryKeys.projectView(projectId) });
      void qc.invalidateQueries({ queryKey: queryKeys.projectAccess(projectId) });
      void qc.invalidateQueries({ queryKey: queryKeys.account });
    },
  });
}

export function useDeletePoster(projectId: string) {
  const token = useToken();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (posterId: string) =>
      apiFetch<void>(`/projects/${projectId}/posters/${posterId}`, required(token), {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['projects', projectId, 'posters'] });
      void qc.invalidateQueries({ queryKey: queryKeys.projectView(projectId) });
      void qc.invalidateQueries({ queryKey: queryKeys.projectAccess(projectId) });
      void qc.invalidateQueries({ queryKey: queryKeys.account });
    },
  });
}

/**
 * Posts the original straight to S3 under a size-capped policy, then asks the
 * API to re-encode it. Resolves to the stored image key. `keep` lists the
 * images the open edit uses; the API deletes the project's other unsaved uploads.
 */
export function useUploadImage(projectId: string) {
  const token = useToken();
  const qc = useQueryClient();
  return async (file: File, keep: string[]): Promise<string> => {
    const imageKey = isLocalProjectId(projectId)
      ? await uploadLocalImage(file, keep)
      : await uploadProjectImage(projectId, required(token), file, keep);
    void qc.invalidateQueries({ queryKey: queryKeys.account });
    void qc.invalidateQueries({ queryKey: queryKeys.projectAccess(projectId) });
    return imageKey;
  };
}

/** Uploads a photo of the finished wall, replacing any earlier one. Saved at once, outside edit mode. */
export function useSetWallPhoto(projectId: string) {
  const token = useToken();
  const qc = useQueryClient();
  return useMutation({
    networkMode: isLocalProjectId(projectId) ? 'always' : 'online',
    mutationFn: ({ wallId, file }: { wallId: string; file: File }) =>
      isLocalProjectId(projectId)
        ? setLocalWallPhoto(projectId, wallId, file)
        : uploadWallPhoto(projectId, wallId, required(token), file),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.projectView(projectId) }),
  });
}

export function useRemoveWallPhoto(projectId: string) {
  const token = useToken();
  const qc = useQueryClient();
  return useMutation({
    networkMode: isLocalProjectId(projectId) ? 'always' : 'online',
    mutationFn: (wallId: string) =>
      isLocalProjectId(projectId)
        ? removeLocalWallPhoto(projectId, wallId)
        : apiFetch<void>(`/projects/${projectId}/walls/${wallId}/photo`, required(token), { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.projectView(projectId) }),
  });
}

export function useAccount() {
  const token = useToken();
  return useQuery({
    queryKey: queryKeys.account,
    enabled: token !== null,
    queryFn: () => apiFetch<AccountSummary>('/account', token!),
  });
}

export function useProjectAccess(projectId: string) {
  const token = useToken();
  const local = isLocalProjectId(projectId);
  return useQuery({
    queryKey: queryKeys.projectAccess(projectId),
    enabled: local || (token !== null && projectId !== ''),
    networkMode: local ? 'always' : 'online',
    queryFn: () => (local ? localProjectAccess(projectId) : apiFetch<ProjectAccess>(`/projects/${projectId}/access`, token!)),
  });
}

// --- placements ------------------------------------------------------------

export function usePlacements(projectId: string, wallId: string | undefined) {
  const token = useToken();
  return useQuery({
    queryKey: ['projects', projectId, 'walls', wallId, 'placements'] as const,
    enabled: token !== null && wallId !== undefined,
    queryFn: () =>
      apiFetch<{ placements: Placement[] }>(
        `/projects/${projectId}/walls/${wallId}/placements`,
        token!,
      ),
  });
}

export function useSavePlacements(projectId: string, wallId: string | undefined) {
  const token = useToken();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (placements: Placement[]) =>
      apiFetch<{ placements: Placement[] }>(
        `/projects/${projectId}/walls/${wallId}/placements`,
        required(token),
        { method: 'PUT', body: JSON.stringify({ placements }) },
      ),
    onSuccess: (data) => {
      qc.setQueryData(
        ['projects', projectId, 'walls', wallId, 'placements'],
        data,
      );
      void qc.invalidateQueries({ queryKey: queryKeys.projectView(projectId) });
    },
  });
}

export function useUpdatePoster(projectId: string) {
  const token = useToken();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ posterId, poster }: { posterId: string; poster: CreatePosterInput }) =>
      apiFetch<{ poster: Poster }>(`/projects/${projectId}/posters/${posterId}`, required(token), {
        method: 'PUT',
        body: JSON.stringify(poster),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['projects', projectId, 'posters'] });
      void qc.invalidateQueries({ queryKey: queryKeys.projectView(projectId) });
      void qc.invalidateQueries({ queryKey: queryKeys.projectAccess(projectId) });
      void qc.invalidateQueries({ queryKey: queryKeys.account });
    },
  });
}

// --- previews & browse -----------------------------------------------------

export function useProjectPreviews() {
  const token = useToken();
  return useQuery({
    queryKey: ['projects', 'previews'] as const,
    enabled: token !== null,
    queryFn: () =>
      apiFetch<{ projects: ProjectPreview[] }>('/projects/previews', token!),
  });
}

export interface BrowseQuery {
  q: string;
  widthIn: string;
  heightIn: string;
  offset: number;
  limit: number;
}

/**
 * Public projects. No token — browsing for ideas does not require an account,
 * and the index this reads only contains projects explicitly made public.
 */
export function useBrowsePublic(query: BrowseQuery) {
  const params = new URLSearchParams();
  if (query.q.trim() !== '') params.set('q', query.q.trim());
  if (query.widthIn.trim() !== '') params.set('widthIn', query.widthIn.trim());
  if (query.heightIn.trim() !== '') params.set('heightIn', query.heightIn.trim());
  params.set('offset', String(query.offset));
  params.set('limit', String(query.limit));

  return useQuery({
    queryKey: ['public', 'projects', params.toString()] as const,
    queryFn: async () => {
      const res = await fetch(`${getConfig().apiUrl}/public/projects?${params}`);
      if (!res.ok) throw new Error(`Browse failed with ${res.status}`);
      return (await res.json()) as {
        projects: ProjectPreview[];
        total: number;
        truncated: boolean;
      };
    },
  });
}

export function useSendFeedback() {
  const token = useToken();
  return useMutation({
    mutationFn: async (request: FeedbackRequest) => {
      const res = await fetch(`${getConfig().apiUrl}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token === null ? {} : { Authorization: `Bearer ${token}` }) },
        body: JSON.stringify(request),
      });
      if (!res.ok) throw await apiErrorFrom(res);
    },
  });
}

export function useUpdateProject(projectId: string) {
  const token = useToken();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; visibility: 'private' | 'public'; version: number }) =>
      apiFetch<{ project: Project }>(`/projects/${projectId}`, required(token), {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.project(projectId) });
      void qc.invalidateQueries({ queryKey: ['projects', 'previews'] });
      void qc.invalidateQueries({ queryKey: ['public', 'projects'] });
    },
  });
}

/**
 * Loads a project for whoever is looking.
 *
 * Sends the token when there is one, and works without it — a public project
 * opens for signed-out visitors too. `isOwner` in the response is what decides
 * whether the page offers any editing.
 */
export function useProjectView(id: string) {
  const token = useToken();
  const local = isLocalProjectId(id);
  return useQuery({
    queryKey: ['projects', id, 'view', local ? 'local' : token === null ? 'anon' : 'auth'] as const,
    enabled: id !== '',
    networkMode: local ? 'always' : 'online',
    queryFn: async () => {
      if (local) return localProjectView(id);
      const res = await fetch(`${getConfig().apiUrl}/projects/${id}/view`, {
        headers: token === null ? {} : { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error(res.status === 404 ? 'Not found' : `Failed with ${res.status}`);
      }
      return (await res.json()) as ProjectView;
    },
  });
}

/**
 * Admin takedown. The view is marked private in the cache rather than refetched,
 * because a refetch now answers 404 to anyone but the owner.
 */
export function useUnpublishProject(projectId: string) {
  const token = useToken();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<void>(`/admin/projects/${projectId}/unpublish`, required(token), { method: 'POST' }),
    onSuccess: () => {
      qc.setQueriesData<ProjectView>({ queryKey: queryKeys.projectView(projectId) }, (view) =>
        view === undefined ? view : { ...view, project: { ...view.project, visibility: 'private' }, canUnpublish: false },
      );
      void qc.invalidateQueries({ queryKey: ['public', 'projects'] });
    },
  });
}
