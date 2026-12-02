import type {
  countUploadsSince,
  deleteImageRecord,
  getImage,
  listImages,
  putImage,
  recordUpload,
} from '../db/images.js';
import type { accountFor } from './accountFor.js';

export interface AccountDb {
  accountFor: typeof accountFor;
  listImages: typeof listImages;
  getImage: typeof getImage;
  putImage: typeof putImage;
  deleteImageRecord: typeof deleteImageRecord;
  countUploadsSince: typeof countUploadsSince;
  recordUpload: typeof recordUpload;
}
