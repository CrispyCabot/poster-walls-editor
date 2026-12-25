export interface SavedFile {
  uri: string;
  /** The name Android saved it under, which gets a number added when the name is taken. */
  name: string;
  inDownloads: boolean;
}
