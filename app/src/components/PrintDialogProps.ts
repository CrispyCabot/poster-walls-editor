import type { PrintChoices } from '@pwe/print';
import type { PdfFile } from '../print/PdfFile.js';

export interface PrintDialogProps {
  onPrint: (choices: PrintChoices) => Promise<PdfFile>;
  onClose: () => void;
}
