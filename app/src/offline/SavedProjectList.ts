import type { ProjectPreview } from '@pwe/shared';

export interface SavedProjectList {
  savedAt: string;
  projects: ProjectPreview[];
}
