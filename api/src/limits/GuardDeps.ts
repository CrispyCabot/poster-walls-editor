import type { ImageStore } from '../images/ImageStore.js';
import type { PosterDb } from '../routes/posters.js';
import type { ProjectDb } from '../routes/projects.js';
import type { WallPhotoDb } from '../wallPhotos/WallPhotoDb.js';
import type { AccountDb } from './AccountDb.js';

export interface GuardDeps {
  projectDb: ProjectDb;
  posterDb: PosterDb;
  accountDb: AccountDb;
  imageStore: ImageStore;
  wallPhotoDb: WallPhotoDb;
}
