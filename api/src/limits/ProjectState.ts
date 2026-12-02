import type { Poster, Wall } from '@pwe/shared';
import type { Account } from './Account.js';

export interface ProjectState {
  account: Account;
  walls: Wall[];
  posters: Poster[];
  /** The project is past the plan's project limit, so only deletes are allowed. */
  readOnly: boolean;
  readOnlyWallIds: Set<string>;
  readOnlyPosterIds: Set<string>;
}
