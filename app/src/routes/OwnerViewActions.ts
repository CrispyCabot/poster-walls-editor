import type { LengthMode } from '@pwe/layout-engine';
import type { PrintChoices } from '@pwe/print';
import type { ReactNode } from 'react';
import type { PdfFile } from '../print/PdfFile.js';

/** What an owner can do from the read-only view of their own project. */
export interface OwnerViewActions {
  onEdit: () => void;
  isStartingEdit: boolean;
  /** Set when the project cannot be edited, saying why. */
  editBlockedReason?: ReactNode;
  onPrint: (choices: PrintChoices, lengthMode: LengthMode) => Promise<PdfFile>;
  /** Export reads every picture, so it needs the pictures within reach. */
  exportable: boolean;
}
