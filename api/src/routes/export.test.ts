import type { Placement, Poster, Wall } from '@pwe/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import type { AuthedUser } from '../auth.js';
import type { ProjectContents } from '../db/ProjectContents.js';
import type { AccountExport } from '../export/AccountExport.js';
import type { ImageRecord } from '../images/ImageRecord.js';
import { fakeAccountDb } from '../testing/fakes.js';
import { EXPORT_VERSION } from './export.js';
import type { ProjectDb } from './projects.js';

const SUB = 'user-1';
const OTHER = 'user-2';
const IMAGE_KEY = `uploads/${SUB}/11111111-1111-4111-8111-111111111111.webp`;
const PHOTO_KEY = `uploads/${SUB}/wall-photos/22222222-2222-4222-8222-222222222222.webp`;
const NOW = new Date('2026-12-17T15:04:05.000Z');

const wall: Wall = {
  id: 'wall-1',
  name: 'Living room',
  widthIn: 120,
  heightIn: 96,
  obstructions: [{ id: 'door-1', kind: 'door', label: 'Door', xIn: 0, yIn: 0, widthIn: 36, heightIn: 80 }],
  backgroundColor: '#FFFFFF',
};
const posters: Poster[] = [
  { id: 'poster-1', name: 'Map', widthIn: 24, heightIn: 36, frameWidthIn: 1, frameColor: '#000000', shape: 'rect', imageKey: IMAGE_KEY },
  { id: 'poster-2', name: 'Blank', widthIn: 11, heightIn: 14, frameWidthIn: 1, frameColor: '#000000', shape: 'circle' },
];
const placements: Placement[] = [{ posterId: 'poster-1', centerXIn: 60, centerYIn: 57 }];
const image: ImageRecord = {
  imageId: '11111111-1111-4111-8111-111111111111',
  imageKey: IMAGE_KEY,
  projectId: 'mine',
  bytes: 1234,
  createdAt: '2026-12-01T00:00:00.000Z',
};

function contents(id: string, ownerId: string, updatedAt: string): ProjectContents {
  return {
    project: { id, ownerId, name: id, visibility: 'private', version: 3, createdAt: '2026-11-01T00:00:00.000Z', updatedAt },
    walls: [wall],
    posters,
    placementsByWall: new Map([[wall.id, placements]]),
    wallPhotos: new Map(
      id === 'mine' ? [[wall.id, { wallId: wall.id, imageKey: PHOTO_KEY, bytes: 4321, uploadedAt: '2026-12-12T00:00:00.000Z' }]] : [],
    ),
  };
}

function build(options: { user?: AuthedUser; projectCount?: number; maxBytes?: number } = {}) {
  const user = options.user ?? { sub: SUB, username: SUB, groups: [] };
  const stored = new Map<string, ProjectContents>([
    ['mine', contents('mine', SUB, '2026-12-10T00:00:00.000Z')],
    ['mine-newer', contents('mine-newer', SUB, '2026-12-15T00:00:00.000Z')],
    ['theirs', contents('theirs', OTHER, '2026-12-16T00:00:00.000Z')],
  ]);
  // The caller's index names "theirs" too, standing in for a stale entry.
  const indexed = ['mine', 'mine-newer', 'theirs'];
  const extra = Array.from({ length: (options.projectCount ?? indexed.length) - indexed.length }, (_, i) => `extra-${i}`);
  const db = {
    listProjects: async () =>
      [...indexed, ...extra].map((id) => ({
        id,
        name: id,
        visibility: 'private',
        updatedAt: stored.get(id)?.project.updatedAt ?? '2026-01-01T00:00:00.000Z',
      })),
  } as unknown as ProjectDb;
  const loaded: string[] = [];
  const tokens: string[] = [];
  const app = createApp({
    verify: async () => user,
    db,
    accountDb: fakeAccountDb('pro', [image]).db,
    dataExport: {
      db: {
        loadProjectContents: async (id, ownerId) => {
          loaded.push(id);
          const found = stored.get(id);
          return found !== undefined && found.project.ownerId === ownerId ? found : null;
        },
      },
      lookupEmail: async (token) => {
        tokens.push(token);
        return 'chris@example.test';
      },
      settings: () => ({ maxProjects: 5, maxBytes: options.maxBytes ?? 1_000_000, imageBaseUrl: 'https://cdn.example.test' }),
      now: () => NOW,
    },
  });
  const download = () => app.request('/account/export', { headers: { Authorization: 'Bearer token-abc' } });
  return { app, download, loaded, tokens };
}

beforeEach(() => {
  vi.stubEnv('MCP_CLIENT_ID', 'mcp-client');
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GET /account/export', () => {
  it('downloads the account and only the projects the caller owns, newest first', async () => {
    const { download, tokens } = build();
    const res = await download();
    expect(res.status).toBe(200);
    const body = (await res.json()) as AccountExport;

    expect(body.exportVersion).toBe(EXPORT_VERSION);
    expect(body.generatedAt).toBe(NOW.toISOString());
    expect(body.account).toEqual({
      sub: SUB,
      email: 'chris@example.test',
      plan: 'pro',
      limits: expect.objectContaining({ projects: 100 }),
      usage: { projects: 2, uploadedImages: 1 },
      billing: null,
    });
    expect(tokens).toEqual(['token-abc']);
    expect(body.projects.map((p) => p.id)).toEqual(['mine-newer', 'mine']);
    expect(JSON.stringify(body)).not.toContain('theirs');
  });

  it('includes walls with obstructions and placements, and posters with image URLs instead of keys', async () => {
    const body = (await (await build().download()).json()) as AccountExport;
    const project = body.projects[0]!;

    expect(project).not.toHaveProperty('ownerId');
    expect(project).not.toHaveProperty('version');
    expect(project.walls).toEqual([{ ...wall, placements }]);
    expect(project.posters[0]).toEqual({
      id: 'poster-1',
      name: 'Map',
      widthIn: 24,
      heightIn: 36,
      frameWidthIn: 1,
      frameColor: '#000000',
      shape: 'rect',
      imageUrl: `https://cdn.example.test/i/${IMAGE_KEY}`,
    });
    expect(project.posters[1]).not.toHaveProperty('imageUrl');
    expect(body.uploadedImages).toEqual([
      {
        id: image.imageId,
        url: `https://cdn.example.test/i/${IMAGE_KEY}`,
        projectId: 'mine',
        bytes: 1234,
        uploadedAt: image.createdAt,
      },
    ]);
  });

  it('includes the finished wall photo as a link', async () => {
    const body = (await (await build().download()).json()) as AccountExport;
    const mine = body.projects.find((p) => p.id === 'mine')!;
    expect(mine.walls[0]!.finishedPhoto).toEqual({
      url: `https://cdn.example.test/i/${PHOTO_KEY}`,
      bytes: 4321,
      uploadedAt: '2026-12-12T00:00:00.000Z',
    });
  });

  it('is sent as a dated JSON attachment', async () => {
    const res = await build().download();
    expect(res.headers.get('Content-Type')).toBe('application/json; charset=utf-8');
    expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="poster-walls-export-2026-12-17.json"');
  });

  it('lets the app read the filename across origins', async () => {
    const res = await build().app.request('/account/export', {
      headers: { Authorization: 'Bearer token-abc', Origin: 'https://poster-editor.example.test' },
    });
    expect(res.headers.get('Access-Control-Expose-Headers')).toBe('Content-Disposition');
  });

  it('refuses connector tokens', async () => {
    const { download, loaded } = build({ user: { sub: SUB, username: SUB, groups: [], clientId: 'mcp-client' } });
    const res = await download();
    expect(res.status).toBe(403);
    expect(loaded).toEqual([]);
  });

  it('requires a bearer token', async () => {
    const res = await build().app.request('/account/export');
    expect(res.status).toBe(401);
  });

  it('refuses accounts with more projects than the limit before reading them', async () => {
    const { download, loaded } = build({ projectCount: 6 });
    const res = await download();
    expect(res.status).toBe(413);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('export_too_large');
    expect(loaded).toEqual([]);
  });

  it('refuses an export larger than the byte limit', async () => {
    const res = await build({ maxBytes: 500 }).download();
    expect(res.status).toBe(413);
  });
});
