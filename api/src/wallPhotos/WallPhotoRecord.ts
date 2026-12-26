import type { WallPhoto } from '@pwe/shared';

export interface WallPhotoRecord extends WallPhoto {
  wallId: string;
  bytes: number;
}
