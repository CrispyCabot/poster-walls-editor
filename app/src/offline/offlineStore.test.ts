import type { ProjectPreview } from '@pwe/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProjectView } from '../api/ProjectView.js';

const files = new Map<string, string>();
const children = (dir: string) => {
  const prefix = dir === '' ? '' : `${dir}/`;
  const names = [...files.keys()].filter((p) => p.startsWith(prefix)).map((p) => p.slice(prefix.length).split('/')[0]!);
  return [...new Set(names)].map((name) => ({ name }));
};

vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    getUri: async ({ path }: { path: string }) => ({ uri: `file:///data/${path}` }),
    readdir: async ({ path }: { path: string }) => ({ files: children(path) }),
    writeFile: async ({ path, data }: { path: string; data: string }) => void files.set(path, data),
    readFile: async ({ path }: { path: string }) => ({ data: files.get(path)! }),
    deleteFile: async ({ path }: { path: string }) => void files.delete(path),
    rmdir: async ({ path }: { path: string }) => {
      for (const key of [...files.keys()]) if (key.startsWith(`${path}/`)) files.delete(key);
    },
  },
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { convertFileSrc: (uri: string) => uri.replace('file:///data', 'https://localhost/_capacitor_file_') },
  CapacitorHttp: { get: async ({ url }: { url: string }) => ({ status: 200, data: `base64 of ${url}` }) },
}));

vi.mock('../config.js', () => ({ getConfig: () => ({ imageBaseUrl: 'https://images.test' }) }));

const store = await import('./offlineStore.js');

function viewOf(id: string, imageKeys: string[]): ProjectView {
  return {
    project: { id, name: id, visibility: 'private', updatedAt: '2026-12-17T00:00:00.000Z' },
    walls: [],
    posters: imageKeys.map((imageKey, i) => ({ id: `${id}-${i}`, imageKey }) as ProjectView['posters'][number]),
    placementsByWall: {},
    wallPhotos: {},
    isOwner: true,
    canUnpublish: false,
  };
}

const previewOf = (id: string) => ({ id }) as ProjectPreview;

describe('offline copies', () => {
  beforeEach(async () => {
    files.clear();
    await store.clearOfflineCopies();
    await store.loadOfflineStore();
  });

  it('serves a saved project and its pictures from the device', async () => {
    await store.saveProjectView(viewOf('p1', ['uploads/u1/a.webp']), 'u1');

    expect(files.get('offline/images/uploads/u1/a.webp')).toBe('base64 of https://images.test/i/uploads/u1/a.webp');
    expect(store.offlineImageUrl('uploads/u1/a.webp')).toBe(
      'https://localhost/_capacitor_file_/offline/images/uploads/u1/a.webp',
    );
    expect(store.offlineImageUrl('uploads/u1/other.webp')).toBeUndefined();
    expect((await store.loadSavedProjectView('p1'))?.view.project.id).toBe('p1');
  });

  it('lists only the projects that were opened and saved', async () => {
    await store.saveProjectView(viewOf('p1', []), 'u1');
    await store.saveProjectList([previewOf('p1'), previewOf('p2')], 'u1');

    expect((await store.loadSavedProjectList())?.projects.map((p) => p.id)).toEqual(['p1']);
  });

  it('drops pictures no saved project uses any more', async () => {
    await store.saveProjectView(viewOf('p1', ['a.webp', 'b.webp']), 'u1');
    await store.saveProjectView(viewOf('p2', ['b.webp']), 'u1');
    await store.forgetProject('p1');

    expect(store.offlineImageUrl('a.webp')).toBeUndefined();
    expect(store.offlineImageUrl('b.webp')).toBeDefined();
    expect(files.has('offline/images/a.webp')).toBe(false);
    expect(await store.loadSavedProjectView('p1')).toBeNull();
  });

  it('clears the last user’s copies when someone else signs in', async () => {
    await store.saveProjectView(viewOf('p1', ['a.webp']), 'u1');
    await store.saveProjectView(viewOf('p9', []), 'u2');

    expect(await store.loadSavedProjectView('p1')).toBeNull();
    expect(store.offlineImageUrl('a.webp')).toBeUndefined();
  });

  it('keeps finished wall photos for offline viewing', async () => {
    const view = { ...viewOf('p1', []), wallPhotos: { w1: { imageKey: 'uploads/u1/wall-photos/w.webp', uploadedAt: '' } } };
    await store.saveProjectView(view, 'u1');

    expect(store.offlineImageUrl('uploads/u1/wall-photos/w.webp')).toBeDefined();
  });

  it('opens a copy saved before finished wall photos existed', async () => {
    const { wallPhotos: _none, ...older } = viewOf('p1', []);
    await store.saveProjectView(viewOf('p1', []), 'u1');
    files.set('offline/projects/p1.json', JSON.stringify({ savedAt: '', view: older }));

    expect((await store.loadSavedProjectView('p1'))?.view.wallPhotos).toEqual({});
  });

  it('reads back what an earlier launch saved', async () => {
    await store.saveProjectView(viewOf('p1', ['a.webp']), 'u1');
    await store.loadOfflineStore();

    expect(store.offlineImageUrl('a.webp')).toBeDefined();
    expect((await store.loadSavedProjectView('p1'))?.view.project.id).toBe('p1');
  });
});
