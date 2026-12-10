import type { ProjectDraft } from './ProjectDraft.js';

export interface HistoryStep {
  draft: ProjectDraft;
  mergeKey?: string;
}
