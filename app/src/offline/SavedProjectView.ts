import type { ProjectView } from '../api/ProjectView.js';

export interface SavedProjectView {
  savedAt: string;
  view: ProjectView;
}
