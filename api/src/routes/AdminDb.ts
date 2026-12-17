import type { forgetPublicIndex } from '../db/previews.js';
import type { findProject, renameProject } from '../db/projects.js';

export interface AdminDb {
  findProject: typeof findProject;
  renameProject: typeof renameProject;
  forgetPublicIndex: typeof forgetPublicIndex;
}
