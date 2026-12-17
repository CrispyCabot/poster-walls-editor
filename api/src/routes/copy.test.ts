import type { Placement, Poster, Wall } from '@pwe/shared';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type { AuthedUser } from '../auth.js';
import type { ImageRecord } from '../images/ImageRecord.js';
import type { Plan } from '../limits/plans.js';
import { fakeAccountDb, fakeImageStore } from '../testing/fakes.js';
import type { PosterDb } from './posters.js';
import type { ProjectDb } from './projects.js';
import type { WallDb } from './walls.js';

const SUB = 'user-1';
const TOKEN = 'token';
const user: AuthedUser = { sub: SUB, username: 'chris', groups: [] };
const IMAGE_ID = '11111111-1111-4111-8111-111111111111';
const IMAGE_KEY = `uploads/${SUB}/${IMAGE_ID}.webp`;

interface Store {
  walls: Wall[];
  posters: Poster[];
  placements: Record<string, Placement[]>;
}

function build(options: { plan?: Plan; images?: ImageRecord[]; failPlacements?: boolean } = {}) {
  const projects = new Map<string, Store>([['source', { walls: [], posters: [], placements: {} }]]);
  let next = 0;
  const id = (prefix: string) => `${prefix}-${++next}`;
  const owns = (pid: string, sub: string) => sub === SUB && projects.has(pid);

  const db = {
    listProjects: async () =>
      [...projects.keys()].map((pid) => ({ id: pid, name: pid, visibility: 'private', updatedAt: '2026-01-01T00:00:00.000Z' })),
    loadProject: async (pid: string, sub: string) =>
      owns(pid, sub)
        ? { project: { id: pid, ownerId: SUB, name: pid, visibility: 'private', version: 1, createdAt: '', updatedAt: '' }, walls: projects.get(pid)!.walls }
        : null,
    createProject: async (input: { name: string; visibility: string }) => {
      const pid = id('proj');
      projects.set(pid, { walls: [], posters: [], placements: {} });
      return { id: pid, ownerId: SUB, ...input, version: 1, createdAt: '', updatedAt: '' };
    },
    deleteProject: async (pid: string) => projects.delete(pid),
  } as unknown as ProjectDb;

  const wallDb = {
    addWall: async (pid: string, sub: string, input: Omit<Wall, 'id'>) => {
      if (!owns(pid, sub)) return null;
      const wall = { id: id('wall'), ...input };
      projects.get(pid)!.walls.push(wall);
      return wall;
    },
  } as unknown as WallDb;

  const posterDb = {
    listPosters: async (pid: string, sub: string) => (owns(pid, sub) ? [...projects.get(pid)!.posters] : null),
    addPoster: async (pid: string, sub: string, input: Omit<Poster, 'id'>) => {
      if (!owns(pid, sub)) return null;
      const poster = { id: id('poster'), ...input };
      projects.get(pid)!.posters.push(poster);
      return poster;
    },
    putPlacements: async (pid: string, _sub: string, wallId: string, placements: Placement[]) => {
      if (options.failPlacements === true) throw new Error('boom');
      projects.get(pid)!.placements[wallId] = placements;
      return placements;
    },
  } as unknown as PosterDb;

  const accounts = fakeAccountDb(options.plan ?? 'pro', options.images ?? []);
  const images = fakeImageStore(new Map([[`i/${IMAGE_KEY}`, new Uint8Array([1, 2, 3])]]));
  const app = createApp({
    verify: async () => user,
    db,
    wallDb,
    posterDb,
    accountDb: accounts.db,
    imageStore: images.store,
  });
  const copy = (body: unknown) =>
    app.request('/projects/source/copy', {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  return { copy, projects, accounts, images };
}

const wall: Wall = { id: 'w', name: 'North', widthIn: 100, heightIn: 90, obstructions: [], backgroundColor: '#FFFFFF' };
const poster = (posterId: string, imageKey?: string): Poster => ({
  id: posterId,
  name: posterId,
  widthIn: 10,
  heightIn: 12,
  frameWidthIn: 1,
  frameColor: '#000000',
  shape: 'rect',
  ...(imageKey === undefined ? {} : { imageKey }),
});
const sourceImage: ImageRecord = { imageId: IMAGE_ID, imageKey: IMAGE_KEY, projectId: 'source', bytes: 3, createdAt: '' };

describe('POST /projects/:id/copy', () => {
  it('creates a new project with new ids, remapped placements and its own copy of each image', async () => {
    const { copy, projects, accounts, images } = build({ images: [sourceImage] });
    const res = await copy({
      name: 'Copy',
      walls: [wall],
      posters: [poster('draft-a', IMAGE_KEY), poster('p2')],
      placementsByWall: { w: [{ posterId: 'draft-a', centerXIn: 40, centerYIn: 50 }] },
    });
    expect(res.status).toBe(201);
    const { project } = (await res.json()) as { project: { id: string; name: string } };
    expect(project.name).toBe('Copy');

    const created = projects.get(project.id)!;
    expect(created.walls).toHaveLength(1);
    const [first] = created.posters;
    expect(first!.imageKey).not.toBe(IMAGE_KEY);
    expect(images.objects.get(`i/${first!.imageKey}`)).toEqual(new Uint8Array([1, 2, 3]));
    expect(accounts.images.find((i) => i.imageKey === first!.imageKey)?.projectId).toBe(project.id);
    expect(created.placements[created.walls[0]!.id]).toEqual([{ posterId: first!.id, centerXIn: 40, centerYIn: 50 }]);
    expect(projects.get('source')!.posters).toHaveLength(0);
  });

  it('refuses an image uploaded to another project', async () => {
    const { copy } = build({ images: [{ ...sourceImage, projectId: 'elsewhere' }] });
    const res = await copy({ name: 'Copy', walls: [], posters: [poster('a', IMAGE_KEY)], placementsByWall: {} });
    expect(res.status).toBe(400);
  });

  it('refuses placements that point at unknown posters', async () => {
    const { copy } = build();
    const res = await copy({
      name: 'Copy',
      walls: [wall],
      posters: [],
      placementsByWall: { w: [{ posterId: 'ghost', centerXIn: 1, centerYIn: 1 }] },
    });
    expect(res.status).toBe(400);
  });

  it('keeps to the plan limits', async () => {
    const { copy } = build({ plan: 'free' });
    const res = await copy({ name: 'Copy', walls: [wall, { ...wall, id: 'w2' }], posters: [], placementsByWall: {} });
    expect(res.status).toBe(429);
  });

  it('removes the half-made project and copied images when a step fails', async () => {
    const { copy, projects, accounts } = build({ images: [sourceImage], failPlacements: true });
    const res = await copy({
      name: 'Copy',
      walls: [wall],
      posters: [poster('a', IMAGE_KEY)],
      placementsByWall: { w: [{ posterId: 'a', centerXIn: 40, centerYIn: 50 }] },
    });
    expect(res.status).toBe(500);
    expect([...projects.keys()]).toEqual(['source']);
    expect(accounts.images).toEqual([sourceImage]);
  });
});
