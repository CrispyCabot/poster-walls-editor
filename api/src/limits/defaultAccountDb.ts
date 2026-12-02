import {
  countUploadsSince,
  deleteImageRecord,
  getImage,
  listImages,
  putImage,
  recordUpload,
} from '../db/images.js';
import type { AccountDb } from './AccountDb.js';
import { accountFor } from './accountFor.js';

export const defaultAccountDb: AccountDb = {
  accountFor,
  listImages,
  getImage,
  putImage,
  deleteImageRecord,
  countUploadsSince,
  recordUpload,
};
