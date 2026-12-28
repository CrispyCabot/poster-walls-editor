import type { WallPictureSource } from '../print/WallPictureSource.js';
import type { DraftApi } from './DraftApi.js';
import type { ProjectDraft } from './ProjectDraft.js';

/** Where an owner's edits go: the account's API, or this device for a project saved only here. */
export interface ProjectWriter {
  draftApi: DraftApi;
  copy: (draft: ProjectDraft, name: string) => Promise<{ id: string }>;
  releaseUnusedImages: (keep: string[]) => Promise<void>;
  drawWall: WallPictureSource;
}
