import type { ImageRecord } from '../images/ImageRecord.js';
import type { ImageStore } from '../images/ImageStore.js';
import type { AccountDb } from '../limits/AccountDb.js';
import { PLAN_LIMITS, type Plan } from '../limits/plans.js';
import type { WallPhotoDb } from '../wallPhotos/WallPhotoDb.js';
import type { WallPhotoRecord } from '../wallPhotos/WallPhotoRecord.js';

export function fakeAccountDb(plan: Plan = 'pro', images: ImageRecord[] = []) {
  const uploads: Date[] = [];
  const db: AccountDb = {
    accountFor: async () => ({ plan, limits: { ...PLAN_LIMITS[plan] } }),
    listImages: async () => [...images],
    getImage: async (_sub, id) => images.find((i) => i.imageId === id) ?? null,
    putImage: async (_sub, image) => {
      images.push(image);
    },
    deleteImageRecord: async (_sub, id) => {
      const at = images.findIndex((i) => i.imageId === id);
      if (at >= 0) images.splice(at, 1);
    },
    countUploadsSince: async (_sub, since) => uploads.filter((u) => u >= since).length,
    recordUpload: async (_sub, _id, at) => {
      uploads.push(at);
    },
  };
  return { db, images, uploads };
}

export function fakeImageStore(objects = new Map<string, Uint8Array>()) {
  const removed: string[] = [];
  const store: ImageStore = {
    presignUpload: async (key, contentType, maxBytes) => ({
      url: 'https://bucket.example.test',
      fields: { key, 'Content-Type': contentType, max: String(maxBytes) },
    }),
    read: async (key) => objects.get(key) ?? null,
    write: async (key, body) => {
      objects.set(key, body);
    },
    remove: async (key) => {
      removed.push(key);
      objects.delete(key);
    },
    reencode: async (original) => original.slice(0, 4),
  };
  return { store, objects, removed };
}

export function fakeWallPhotoDb(photos = new Map<string, WallPhotoRecord>()) {
  const key = (projectId: string, wallId: string) => `${projectId}/${wallId}`;
  const db: WallPhotoDb = {
    getWallPhoto: async (projectId, wallId) => photos.get(key(projectId, wallId)) ?? null,
    putWallPhoto: async (projectId, photo) => {
      photos.set(key(projectId, photo.wallId), photo);
    },
    deleteWallPhoto: async (projectId, wallId) => {
      photos.delete(key(projectId, wallId));
    },
    listWallPhotos: async (projectId) => [...photos].filter(([k]) => k.startsWith(`${projectId}/`)).map(([, p]) => p),
  };
  return { db, photos, key };
}
