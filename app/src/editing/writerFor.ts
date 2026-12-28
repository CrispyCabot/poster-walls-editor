import { fetchWallPicture } from '../api/fetchWallPicture.js';
import type { ProjectView } from '../api/ProjectView.js';
import { copyLocalProject, isLocalProjectId, localDraftApi, releaseLocalImages } from '../local/localProjects.js';
import { localWallPicture } from '../print/localWallPicture.js';
import type { ProjectWriter } from './ProjectWriter.js';
import { copyProject, draftApi, releaseUnusedImages } from './serverDraftApi.js';

/** Null for an account project while there is no access token. */
export function writerFor(view: ProjectView, accessToken: string | null): ProjectWriter | null {
  const id = view.project.id;
  if (isLocalProjectId(id)) {
    return {
      draftApi: localDraftApi(id),
      copy: copyLocalProject,
      releaseUnusedImages: releaseLocalImages,
      drawWall: (wall) => localWallPicture(wall, view.posters, view.placementsByWall[wall.id] ?? []),
    };
  }
  if (accessToken === null) return null;
  return {
    draftApi: draftApi(id, accessToken),
    copy: (draft, name) => copyProject(id, accessToken, draft, name),
    releaseUnusedImages: (keep) => releaseUnusedImages(id, accessToken, keep),
    drawWall: (wall) => fetchWallPicture(id, wall.id, accessToken),
  };
}
