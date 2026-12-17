import type { ExportedAccount } from './ExportedAccount.js';
import type { ExportedImage } from './ExportedImage.js';
import type { ExportedProject } from './ExportedProject.js';

export interface AccountExport {
  exportVersion: number;
  generatedAt: string;
  account: ExportedAccount;
  uploadedImages: ExportedImage[];
  projects: ExportedProject[];
}
