import type { LookupEmail } from '../account/lookupEmail.js';
import type { ExportDb } from './ExportDb.js';
import type { ExportSettings } from './ExportSettings.js';

export interface ExportDeps {
  db: ExportDb;
  lookupEmail: LookupEmail;
  /** Read per request, so tests that never call the route need no environment. */
  settings: () => ExportSettings;
  now: () => Date;
}
