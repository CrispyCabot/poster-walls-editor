export interface ExportSettings {
  maxProjects: number;
  maxBytes: number;
  /** The site origin that serves uploaded images under `/i/`. */
  imageBaseUrl: string;
}
