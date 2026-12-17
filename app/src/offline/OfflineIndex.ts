import type { SavedProjectEntry } from './SavedProjectEntry.js';

/** What is saved on the device, kept in memory and in `offline/index.json`. */
export interface OfflineIndex {
  /** The Cognito user the copies belong to; another user's sign-in clears them. */
  ownerSub: string | null;
  projects: Record<string, SavedProjectEntry>;
  images: string[];
  hasProjectList: boolean;
}
