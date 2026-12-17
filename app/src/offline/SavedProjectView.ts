import type { ProjectView } from '../api/queries.js';

export interface SavedProjectView {
  savedAt: string;
  view: ProjectView;
}
