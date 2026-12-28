export interface ImportOutcome {
  imported: string[];
  failed: { fileName: string; message: string; overLimit: boolean }[];
}
