import type { ProjectDraft } from './ProjectDraft.js';

export interface SaveResult {
  /** What the server now holds. */
  saved: ProjectDraft;
  /** The draft with any newly created walls and posters given their server ids. */
  draft: ProjectDraft;
  error?: unknown;
}
