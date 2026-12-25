import type { SavedFile } from './SavedFile.js';

/** The app's own native plugin, `DownloadsPlugin.java`. */
export interface DownloadsPlugin {
  save(options: { filename: string; mimeType: string; data: string }): Promise<SavedFile>;
  open(options: { uri: string; mimeType: string }): Promise<void>;
}
