import type { Wall, WallPhoto } from '@pwe/shared';

export interface FinishedWallPhotoProps {
  projectId: string;
  wall: Wall;
  photo: WallPhoto | undefined;
  /** The owner, online, on a project they can edit. */
  canChange: boolean;
  isPublic: boolean;
}
