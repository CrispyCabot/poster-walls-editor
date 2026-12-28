export interface PlanLimits {
  projects: number;
  wallsPerProject: number;
  postersPerProject: number;
  /** Uploaded images across all of an account's projects. */
  images: number;
  uploadBytes: number;
  uploadsPerHour: number;
}
