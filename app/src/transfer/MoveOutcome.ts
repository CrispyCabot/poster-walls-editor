export interface MoveOutcome {
  moved: number;
  /** Set when a project could not be moved; it and the ones after it stay on the device. */
  stopped?: { projectName: string; error: unknown };
}
