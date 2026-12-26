import type { Placement, Poster, Wall } from '@pwe/shared';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type { AuthedUser } from '../auth.js';
import type { ImageRecord } from '../images/ImageRecord.js';
import { reencodeImage } from '../images/reencode.js';
import type { PosterDb } from '../routes/posters.js';
import type { ProjectDb } from '../routes/projects.js';
import type { WallDb } from '../routes/walls.js';
import { fakeAccountDb, fakeImageStore, fakeWallPhotoDb } from '../testing/fakes.js';
import type { WallPhotoRecord } from '../wallPhotos/WallPhotoRecord.js';
import { resolveAccount } from './accountFor.js';
import { PLAN_LIMITS, type Plan } from './plans.js';

const SUB = 'user-1';
const TOKEN = 'token';
const user: AuthedUser = { sub: SUB, username: 'chris', groups: [] };
const IMAGE_ID = '11111111-1111-4111-8111-111111111111';
const OWNED_KEY = `uploads/${SUB}/${IMAGE_ID}.webp`;

interface Seed {
  plan?: Plan;
  projects?: number;
  walls?: number;
  posters?: Poster[];
  images?: ImageRecord[];
  placements?: Placement[];
  wallPhotos?: WallPhotoRecord[];
}

const wall = (i: number): Wall => ({
  id: `wall-${i}`,
  name: `Wall ${i}`,
  widthIn: 100,
  heightIn: 90,
  obstructions: [],
  backgroundColor: '#FFFFFF',
});

const poster = (i: number, imageKey?: string): Poster => ({
  id: `poster-${i}`,
  name: `Poster ${i}`,
  widthIn: 10,
  heightIn: 12,
  frameWidthIn: 1,
  frameColor: '#000000',
  shape: 'rect',
  ...(imageKey === undefined ? {} : { imageKey }),
});

const newPoster = { name: 'New', widthIn: 10, heightIn: 12 };

/** Projects are proj-0 (newest) to proj-N (oldest); every route acts on proj-0 unless told otherwise. */
function build(seed: Seed = {}) {
  const projectIds = Array.from({ length: seed.projects ?? 1 }, (_, i) => `proj-${i}`);
  const walls = Array.from({ length: seed.walls ?? 1 }, (_, i) => wall(i));
  const posters = [...(seed.posters ?? [])];
  let placements = [...(seed.placements ?? [])];
  const owns = (pid: string, sub: string) => sub === SUB && projectIds.includes(pid);
  const summary = (id: string, i: number) => ({
    id,
    name: id,
    visibility: 'private' as const,
    updatedAt: `2026-0${9 - Math.min(i, 8)}-01T00:00:00.000Z`,
  });

  const db = {
    listProjects: async () => projectIds.map(summary),
    loadProject: async (pid: string, sub: string) =>
      owns(pid, sub)
        ? { project: { id: pid, ownerId: SUB, name: pid, visibility: 'private', version: 1, createdAt: '', updatedAt: '' }, walls }
        : null,
    createProject: async () => ({ id: 'proj-new', ownerId: SUB, name: 'n', visibility: 'private', version: 1, createdAt: '', updatedAt: '' }),
    renameProject: async (pid: string) => ({ id: pid, ownerId: SUB, name: 'r', visibility: 'private', version: 2, createdAt: '', updatedAt: '' }),
    deleteProject: async (pid: string, sub: string) => owns(pid, sub),
  } as unknown as ProjectDb;

  const wallDb = {
    addWall: async (pid: string, sub: string, input: Omit<Wall, 'id'>) => (owns(pid, sub) ? { id: 'wall-new', ...input } : null),
    updateWall: async (pid: string, sub: string, id: string, input: Omit<Wall, 'id'>) => (owns(pid, sub) ? { id, ...input } : null),
    removeWall: async (pid: string, sub: string) => owns(pid, sub),
  } as unknown as WallDb;

  const posterDb = {
    listPosters: async (pid: string, sub: string) => (owns(pid, sub) ? [...posters] : null),
    addPoster: async (pid: string, sub: string, input: Omit<Poster, 'id'>) => {
      if (!owns(pid, sub)) return null;
      const created = { id: `poster-new-${posters.length}`, ...input };
      posters.push(created);
      return created;
    },
    updatePoster: async (_pid: string, _sub: string, id: string, input: Omit<Poster, 'id'>) => {
      const updated = { id, ...input };
      posters.splice(posters.findIndex((p) => p.id === id), 1, updated);
      return updated;
    },
    removePoster: async (_pid: string, _sub: string, id: string) => {
      posters.splice(posters.findIndex((p) => p.id === id), 1);
      return true;
    },
    getPlacements: async () => placements,
    putPlacements: async (_pid: string, _sub: string, _wid: string, next: Placement[]) => {
      placements = next;
      return next;
    },
  } as unknown as PosterDb;

  const accounts = fakeAccountDb(seed.plan ?? 'free', seed.images ?? []);
  const images = fakeImageStore();
  const wallPhotos = fakeWallPhotoDb(new Map((seed.wallPhotos ?? []).map((p) => [`proj-0/${p.wallId}`, p])));
  const app = createApp({
    verify: async (t) => {
      if (t !== TOKEN) throw new Error('bad token');
      return user;
    },
    db,
    wallDb,
    posterDb,
    accountDb: accounts.db,
    imageStore: images.store,
    wallPhotoDb: wallPhotos.db,
  });

  const send = (method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  return { send, posters, accounts, images, wallPhotos: wallPhotos.photos, placements: () => placements };
}

const errorCode = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;

const image = (overrides: Partial<ImageRecord> = {}): ImageRecord => ({
  imageId: IMAGE_ID,
  imageKey: OWNED_KEY,
  projectId: 'proj-0',
  bytes: 100,
  createdAt: new Date().toISOString(),
  ...overrides,
});

describe('plan resolution', () => {
  it('is free by default, follows the profile, and gives the shared pro and admin groups Pro', () => {
    expect(resolveAccount(user, undefined).plan).toBe('free');
    expect(resolveAccount(user, { plan: 'pro' }).limits).toEqual(PLAN_LIMITS.pro);
    expect(resolveAccount({ ...user, groups: ['pro'] }, undefined).plan).toBe('pro');
    expect(resolveAccount({ ...user, groups: ['admin'] }, { plan: 'free' }).plan).toBe('pro');
  });

  it('lets a per-account override replace single limits', () => {
    const account = resolveAccount(user, { limits: { images: 7, projects: -1, walls: 'x' } });
    expect(account.limits.images).toBe(7);
    expect(account.limits.projects).toBe(PLAN_LIMITS.free.projects);
  });
});

describe('free plan limits', () => {
  it('stops a sixth project', async () => {
    const res = await build({ projects: 5 }).send('POST', '/projects', { name: 'Six' });
    expect(res.status).toBe(429);
    expect(await errorCode(res)).toBe('limit_reached');
  });

  it('allows one wall per project', async () => {
    const res = await build({ walls: 1 }).send('POST', '/projects/proj-0/walls', { name: 'Two', widthIn: 1, heightIn: 1 });
    expect(res.status).toBe(429);
    expect(((await res.json()) as { error: { message: string } }).error.message).toContain('1 wall per project');
  });

  it('stops the 51st poster', async () => {
    const posters = Array.from({ length: 50 }, (_, i) => poster(i));
    const res = await build({ posters }).send('POST', '/projects/proj-0/posters', newPoster);
    expect(res.status).toBe(429);
  });

  it('allows the same counts on Pro', async () => {
    const { send } = build({ plan: 'pro', projects: 5, walls: 1 });
    expect((await send('POST', '/projects', { name: 'Six' })).status).toBe(201);
    expect((await send('POST', '/projects/proj-0/walls', { name: 'Two', widthIn: 1, heightIn: 1 })).status).toBe(201);
  });
});

describe('over the limits after a plan ends', () => {
  it('makes projects past the newest five read-only but still deletable', async () => {
    const { send } = build({ projects: 7 });
    expect((await send('PATCH', '/projects/proj-0', { name: 'x', visibility: 'private', version: 1 })).status).toBe(200);
    const stale = await send('PATCH', '/projects/proj-6', { name: 'x', visibility: 'private', version: 1 });
    expect(stale.status).toBe(403);
    expect(await errorCode(stale)).toBe('read_only');
    expect((await send('POST', '/projects/proj-6/posters', newPoster)).status).toBe(403);
    expect((await send('DELETE', '/projects/proj-6')).status).toBe(204);
  });

  it('lists the read-only projects in the account summary', async () => {
    const res = await build({ projects: 6 }).send('GET', '/account');
    const body = (await res.json()) as { plan: string; usage: { projects: number }; readOnlyProjectIds: string[] };
    expect(body.plan).toBe('free');
    expect(body.usage.projects).toBe(6);
    expect(body.readOnlyProjectIds).toEqual(['proj-5']);
  });

  it('keeps extra walls viewable, lets placements only be removed, and allows deleting them', async () => {
    const placements = [{ posterId: 'poster-0', centerXIn: 10, centerYIn: 10 }];
    const { send } = build({ walls: 3, posters: [poster(0)], placements });
    expect((await send('PUT', '/projects/proj-0/walls/wall-0', { name: 'ok', widthIn: 1, heightIn: 1 })).status).toBe(200);
    expect((await send('PUT', '/projects/proj-0/walls/wall-2', { name: 'no', widthIn: 1, heightIn: 1 })).status).toBe(403);
    const moved = [{ posterId: 'poster-0', centerXIn: 20, centerYIn: 10 }];
    expect((await send('PUT', '/projects/proj-0/walls/wall-2/placements', { placements: moved })).status).toBe(403);
    expect((await send('PUT', '/projects/proj-0/walls/wall-2/placements', { placements: [] })).status).toBe(200);
    expect((await send('DELETE', '/projects/proj-0/walls/wall-2')).status).toBe(204);

    const access = (await (await send('GET', '/projects/proj-0/access')).json()) as { readOnlyWallIds: string[] };
    expect(access.readOnlyWallIds).toEqual(['wall-1', 'wall-2']);
  });
});

describe('poster images', () => {
  it('rejects an image key that was not uploaded to the project', async () => {
    const { send } = build();
    const res = await send('POST', '/projects/proj-0/posters', { ...newPoster, imageKey: 'uploads/someone-else/x.webp' });
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe('invalid_image');
  });

  it('accepts the caller’s upload and an image the project already uses', async () => {
    const { send } = build({ images: [image()], posters: [poster(0, 'legacy.jpg')] });
    expect((await send('POST', '/projects/proj-0/posters', { ...newPoster, imageKey: OWNED_KEY })).status).toBe(201);
    expect((await send('POST', '/projects/proj-0/posters', { ...newPoster, imageKey: 'legacy.jpg' })).status).toBe(201);
  });

  it('deletes an uploaded file with the last poster using it, and leaves older files alone', async () => {
    const { send, images, accounts } = build({
      images: [image()],
      posters: [poster(0, OWNED_KEY), poster(1, OWNED_KEY), poster(2, 'legacy.jpg')],
    });
    await send('DELETE', '/projects/proj-0/posters/poster-0');
    expect(images.removed).toEqual([]);
    await send('DELETE', '/projects/proj-0/posters/poster-1');
    expect(images.removed).toEqual([`i/${OWNED_KEY}`]);
    expect(accounts.images).toEqual([]);
    await send('DELETE', '/projects/proj-0/posters/poster-2');
    expect(images.removed).toEqual([`i/${OWNED_KEY}`]);
  });

  it('deletes the old file when a poster’s image is replaced', async () => {
    const replacement = '22222222-2222-4222-8222-222222222222';
    const { send, images } = build({
      images: [image(), image({ imageId: replacement, imageKey: `uploads/${SUB}/${replacement}.webp` })],
      posters: [poster(0, OWNED_KEY)],
    });
    const res = await send('PUT', '/projects/proj-0/posters/poster-0', {
      ...newPoster,
      imageKey: `uploads/${SUB}/${replacement}.webp`,
    });
    expect(res.status).toBe(200);
    expect(images.removed).toEqual([`i/${OWNED_KEY}`]);
  });

  it('deletes a project’s uploads with the project', async () => {
    const { send, images } = build({ images: [image(), image({ imageId: 'other', projectId: 'proj-9' })] });
    await send('DELETE', '/projects/proj-0');
    expect(images.removed).toEqual([`i/${OWNED_KEY}`]);
  });
});

describe('uploads', () => {
  it('signs an upload capped at the plan’s size and logs it', async () => {
    const { send, accounts } = build();
    const res = await send('POST', '/projects/proj-0/images/upload-url', { contentType: 'image/jpeg', keep: [] });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { uploadId: string; maxBytes: number; upload: { fields: Record<string, string> } };
    expect(body.maxBytes).toBe(PLAN_LIMITS.free.uploadBytes);
    expect(body.upload.fields.key).toBe(`incoming/${SUB}/${body.uploadId}`);
    expect(accounts.uploads).toHaveLength(1);
  });

  it('refuses unsupported types', async () => {
    const res = await build().send('POST', '/projects/proj-0/images/upload-url', { contentType: 'image/svg+xml', keep: [] });
    expect(res.status).toBe(400);
  });

  it('stops at the image limit, counting only uploads a saved poster or the open edit uses', async () => {
    const used = Array.from({ length: 5 }, (_, i) => image({ imageId: `id-${i}`, imageKey: `uploads/${SUB}/k${i}.webp` }));
    const posters = used.map((u, i) => poster(i, u.imageKey));
    const full = await build({ images: used, posters }).send('POST', '/projects/proj-0/images/upload-url', { contentType: 'image/png', keep: [] });
    expect(full.status).toBe(429);

    const kept = await build({ images: used }).send('POST', '/projects/proj-0/images/upload-url', {
      contentType: 'image/png',
      keep: used.map((u) => u.imageKey),
    });
    expect(kept.status).toBe(429);

    const freed = build({ images: used });
    const res = await freed.send('POST', '/projects/proj-0/images/upload-url', { contentType: 'image/png', keep: [used[0]!.imageKey] });
    expect(res.status).toBe(200);
    expect(freed.images.removed).toHaveLength(4);
    expect(freed.accounts.images.map((i) => i.imageKey)).toEqual([used[0]!.imageKey]);
  });

  it('releases uploads that no saved poster or open edit uses, in that project only', async () => {
    const mine = Array.from({ length: 3 }, (_, i) => image({ imageId: `id-${i}`, imageKey: `uploads/${SUB}/k${i}.webp` }));
    const elsewhere = image({ imageId: 'other', imageKey: `uploads/${SUB}/other.webp`, projectId: 'proj-9' });
    const { send, images, accounts } = build({ images: [...mine, elsewhere], posters: [poster(0, mine[0]!.imageKey)] });
    const res = await send('POST', '/projects/proj-0/images/release', { keep: [mine[1]!.imageKey] });
    expect(res.status).toBe(204);
    expect(images.removed).toEqual([`i/${mine[2]!.imageKey}`]);
    expect(accounts.images.map((i) => i.imageKey)).toEqual([mine[0]!.imageKey, mine[1]!.imageKey, elsewhere.imageKey]);
  });

  it('rate limits uploads per hour', async () => {
    const { send, accounts } = build();
    for (let i = 0; i < PLAN_LIMITS.free.uploadsPerHour; i++) accounts.uploads.push(new Date());
    const res = await send('POST', '/projects/proj-0/images/upload-url', { contentType: 'image/png', keep: [] });
    expect(res.status).toBe(429);
    expect(await errorCode(res)).toBe('rate_limited');
  });

  it('re-encodes the upload into the stored image and removes the original', async () => {
    const { send, images, accounts } = build();
    images.objects.set(`incoming/${SUB}/${IMAGE_ID}`, new Uint8Array([1, 2, 3, 4, 5, 6]));
    const res = await send('POST', '/projects/proj-0/images', { uploadId: IMAGE_ID });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ imageKey: OWNED_KEY });
    expect(images.objects.get(`i/${OWNED_KEY}`)).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(images.objects.has(`incoming/${SUB}/${IMAGE_ID}`)).toBe(false);
    expect(accounts.images.map((i) => i.projectId)).toEqual(['proj-0']);
  });

  it('reports an upload that never arrived', async () => {
    const res = await build().send('POST', '/projects/proj-0/images', { uploadId: IMAGE_ID });
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe('upload_missing');
  });
});

describe('finished wall photos', () => {
  const PHOTO_ID = '22222222-2222-4222-8222-222222222222';
  const PHOTO_KEY = `uploads/${SUB}/wall-photos/${PHOTO_ID}.webp`;
  const OLD_KEY = `uploads/${SUB}/wall-photos/old.webp`;
  const oldPhoto = (wallId = 'wall-0'): WallPhotoRecord => ({ wallId, imageKey: OLD_KEY, bytes: 9, uploadedAt: '2026-12-01T00:00:00.000Z' });

  it('signs an upload for an existing wall, counted against the hourly limit but not the image limit', async () => {
    const full = Array.from({ length: 5 }, (_, i) => image({ imageId: `id-${i}`, imageKey: `uploads/${SUB}/k${i}.webp` }));
    const { send, accounts } = build({ images: full, posters: full.map((u, i) => poster(i, u.imageKey)) });
    const res = await send('POST', '/projects/proj-0/walls/wall-0/photo/upload-url', { contentType: 'image/jpeg' });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { uploadId: string; maxBytes: number; upload: { fields: Record<string, string> } };
    expect(body.upload.fields.key).toBe(`incoming/${SUB}/${body.uploadId}`);
    expect(body.maxBytes).toBe(PLAN_LIMITS.free.uploadBytes);
    expect(accounts.uploads).toHaveLength(1);
  });

  it('refuses a wall that is not in the project, and a read-only wall', async () => {
    const missing = await build().send('POST', '/projects/proj-0/walls/nope/photo/upload-url', { contentType: 'image/jpeg' });
    expect(missing.status).toBe(404);
    const readOnlyWall = await build({ walls: 2 }).send('POST', '/projects/proj-0/walls/wall-1/photo/upload-url', { contentType: 'image/jpeg' });
    expect(readOnlyWall.status).toBe(403);
    expect(await errorCode(readOnlyWall)).toBe('read_only');
  });

  it('stores the re-encoded photo and replaces the previous one', async () => {
    const { send, images, wallPhotos } = build({ wallPhotos: [oldPhoto()] });
    images.objects.set(`incoming/${SUB}/${PHOTO_ID}`, new Uint8Array([1, 2, 3, 4, 5, 6]));
    images.objects.set(`i/${OLD_KEY}`, new Uint8Array([9]));
    const res = await send('PUT', '/projects/proj-0/walls/wall-0/photo', { uploadId: PHOTO_ID });
    expect(res.status).toBe(200);
    const { photo } = (await res.json()) as { photo: { imageKey: string; uploadedAt: string } };
    expect(photo.imageKey).toBe(PHOTO_KEY);
    expect(images.objects.get(`i/${PHOTO_KEY}`)).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(images.objects.has(`incoming/${SUB}/${PHOTO_ID}`)).toBe(false);
    expect(images.objects.has(`i/${OLD_KEY}`)).toBe(false);
    expect(wallPhotos.get('proj-0/wall-0')).toMatchObject({ imageKey: PHOTO_KEY, bytes: 4 });
  });

  it('removes the photo, even from a read-only wall', async () => {
    const { send, images, wallPhotos } = build({ walls: 2, wallPhotos: [oldPhoto('wall-1')] });
    const res = await send('DELETE', '/projects/proj-0/walls/wall-1/photo');
    expect(res.status).toBe(204);
    expect(images.removed).toEqual([`i/${OLD_KEY}`]);
    expect(wallPhotos.size).toBe(0);
    expect((await send('DELETE', '/projects/proj-0/walls/wall-1/photo')).status).toBe(404);
  });

  it('goes with its wall and its project', async () => {
    const wallGone = build({ wallPhotos: [oldPhoto()] });
    await wallGone.send('DELETE', '/projects/proj-0/walls/wall-0');
    expect(wallGone.images.removed).toEqual([`i/${OLD_KEY}`]);
    expect(wallGone.wallPhotos.size).toBe(0);

    const projectGone = build({ wallPhotos: [oldPhoto()] });
    await projectGone.send('DELETE', '/projects/proj-0');
    expect(projectGone.images.removed).toEqual([`i/${OLD_KEY}`]);
  });
});

describe('re-encoding', () => {
  it('shrinks to 2400 px on the long edge as WebP', async () => {
    const png = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#336699' } }).png().toBuffer();
    const out = await reencodeImage(png);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe('webp');
    expect([meta.width, meta.height]).toEqual([2400, 1200]);
  });

  it('rejects bytes that are not an image', async () => {
    await expect(reencodeImage(new Uint8Array([1, 2, 3]))).rejects.toThrow('not an image');
  });
});
