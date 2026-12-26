import type { ProjectPreview } from '@pwe/shared';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import type { AuthedUser } from '../auth.js';
import type { ProjectView } from '../db/previews.js';
import type { ProjectRecord } from '../db/projects.js';
import { fakeAccountDb, fakeImageStore } from '../testing/fakes.js';
import type { AdminDb } from './AdminDb.js';
import type { BrowseDb } from './browse.js';

const PID = 'proj-1';
const OWNER = 'owner-1';
const users: Record<string, AuthedUser> = {
  admin: { sub: 'admin-1', username: 'admin', groups: ['admin'] },
  pro: { sub: 'pro-1', username: 'pro', groups: ['pro'] },
  owner: { sub: OWNER, username: 'owner', groups: ['admin'] },
};

function build() {
  const projects = new Map<string, ProjectRecord>([
    [PID, { id: PID, ownerId: OWNER, name: 'Gallery', visibility: 'public', version: 3, createdAt: '', updatedAt: '' }],
  ]);
  const preview = (p: ProjectRecord): ProjectPreview => ({
    id: p.id,
    name: p.name,
    visibility: p.visibility,
    updatedAt: p.updatedAt,
    wall: null,
    posters: [],
    placements: [],
  });

  const adminDb = {
    findProject: async (pid: string) => projects.get(pid) ?? null,
    renameProject: vi.fn(async (pid: string, _owner: string, name: string, visibility: 'private' | 'public', version: number) => {
      const updated = { ...projects.get(pid)!, name, visibility, version: version + 1 };
      projects.set(pid, updated);
      return updated;
    }),
    forgetPublicIndex: vi.fn(),
  } satisfies AdminDb;

  const browseDb = {
    viewProject: async (pid: string, viewer: string | null): Promise<ProjectView | null> => {
      const p = projects.get(pid);
      if (p === undefined) return null;
      const isOwner = viewer === p.ownerId;
      if (!isOwner && p.visibility !== 'public') return null;
      return { project: { id: p.id, name: p.name, visibility: p.visibility, updatedAt: p.updatedAt }, walls: [], posters: [], placementsByWall: {}, wallPhotos: {}, isOwner };
    },
    browsePublic: async () => {
      const listed = [...projects.values()].filter((p) => p.visibility === 'public').map(preview);
      return { projects: listed, total: listed.length, truncated: false };
    },
  } as unknown as BrowseDb;

  const app = createApp({
    verify: async (token) => users[token]!,
    adminDb,
    browseDb,
    accountDb: fakeAccountDb().db,
    imageStore: fakeImageStore().store,
  });
  const unpublish = (token: string, pid = PID) =>
    app.request(`/admin/projects/${pid}/unpublish`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  const view = (token?: string) =>
    app.request(`/projects/${PID}/view`, token === undefined ? {} : { headers: { Authorization: `Bearer ${token}` } });
  return { app, adminDb, projects, unpublish, view };
}

describe('POST /admin/projects/:id/unpublish', () => {
  it('makes the project private through the owner visibility path and clears the browse cache', async () => {
    const { adminDb, projects, unpublish } = build();
    const res = await unpublish('admin');
    expect(res.status).toBe(204);
    expect(adminDb.renameProject).toHaveBeenCalledWith(PID, OWNER, 'Gallery', 'private', 3);
    expect(adminDb.forgetPublicIndex).toHaveBeenCalledOnce();
    expect(projects.get(PID)!.visibility).toBe('private');
  });

  it('removes the project from public browse and from visitors', async () => {
    const { app, unpublish, view } = build();
    const before = (await (await app.request('/public/projects')).json()) as { projects: ProjectPreview[] };
    expect(before.projects.map((p) => p.id)).toEqual([PID]);

    await unpublish('admin');

    const after = (await (await app.request('/public/projects')).json()) as { projects: ProjectPreview[] };
    expect(after.projects).toEqual([]);
    expect((await view()).status).toBe(404);
  });

  it('refuses users outside the admin group', async () => {
    const { adminDb, unpublish } = build();
    const res = await unpublish('pro');
    expect(res.status).toBe(403);
    expect(adminDb.renameProject).not.toHaveBeenCalled();
  });

  it('answers 404 for a missing project', async () => {
    const { unpublish } = build();
    expect((await unpublish('admin', 'nope')).status).toBe(404);
  });

  it('leaves an already private project alone', async () => {
    const { adminDb, unpublish } = build();
    await unpublish('admin');
    expect((await unpublish('admin')).status).toBe(204);
    expect(adminDb.renameProject).toHaveBeenCalledOnce();
  });

  it('needs a signed-in caller', async () => {
    const { app } = build();
    expect((await app.request(`/admin/projects/${PID}/unpublish`, { method: 'POST' })).status).toBe(401);
  });
});

describe('GET /projects/:id/view canUnpublish', () => {
  it('is true only for an admin viewing a project they do not own', async () => {
    const { view } = build();
    const canUnpublish = async (token?: string) => ((await (await view(token)).json()) as { canUnpublish: boolean }).canUnpublish;
    expect(await canUnpublish('admin')).toBe(true);
    expect(await canUnpublish('pro')).toBe(false);
    expect(await canUnpublish('owner')).toBe(false);
    expect(await canUnpublish()).toBe(false);
  });
});
