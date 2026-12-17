import type { PrintChoices } from '@pwe/print';

export interface PrintDialogProps {
  onPrint: (choices: PrintChoices) => Promise<void>;
  onClose: () => void;
}
