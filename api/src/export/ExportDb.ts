import type { loadProjectContents } from '../db/loadProjectContents.js';

export interface ExportDb {
  loadProjectContents: typeof loadProjectContents;
}
