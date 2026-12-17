import type { LengthMode } from '@pwe/layout-engine';
import type { PrintChoices } from '@pwe/print';

/** What an owner can do from the read-only view of their own project. */
export interface OwnerViewActions {
  onEdit: () => void;
  isStartingEdit: boolean;
  /** Set when the project cannot be edited, saying why. */
  editBlockedReason?: string;
  onPrint: (choices: PrintChoices, lengthMode: LengthMode) => Promise<void>;
}
