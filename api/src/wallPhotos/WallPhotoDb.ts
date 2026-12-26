import type { deleteWallPhoto, getWallPhoto, listWallPhotos, putWallPhoto } from '../db/wallPhotos.js';

export interface WallPhotoDb {
  getWallPhoto: typeof getWallPhoto;
  putWallPhoto: typeof putWallPhoto;
  deleteWallPhoto: typeof deleteWallPhoto;
  listWallPhotos: typeof listWallPhotos;
}
