import 'fake-indexeddb/auto';
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { saveDraft } from '../editing/draft.js';
import type { ProjectDraft } from '../editing/ProjectDraft.js';
import { readProjectFile, writeProjectFile } from '../transfer/projectFile.js';
import {
  copyLocalProject,
  createLocalProject,
  deleteLocalProject,
  importLocalBundle,
  listLocalProjects,
  localDraftApi,
  localProjectBundle,
  localProjectView,
  localUsage,
  releaseLocalImages,
  setLocalWallPhoto,
  uploadLocalImage,
} from './localProjects.js';

vi.mock('./encodeLocalImage.js', () => ({
  encodeLocalImage: async (file: Blob) => new Blob([await file.arrayBuffer()], { type: 'image/webp' }),
}));

beforeAll(() => {
  // jsdom's Blob has no arrayBuffer(); the browsers the app runs in do.
  globalThis.Blob = NodeBlob as typeof Blob;
  globalThis.File = NodeFile as typeof File;
  let next = 0;
  URL.createObjectURL = () => `blob:test/${next++}`;
  URL.revokeObjectURL = () => undefined;
});

afterEach(async () => {
  for (const project of await listLocalProjects()) await deleteLocalProject(project.id);
});

const picture = () => new File([new Uint8Array([1, 2, 3])], 'art.webp', { type: 'image/webp' });

async function draftOf(projectId: string): Promise<ProjectDraft> {
  const view = await localProjectView(projectId);
  return {
    name: view.project.name,
    visibility: view.project.visibility,
    version: 0,
    walls: view.walls,
    posters: view.posters,
    placementsByWall: view.placementsByWall,
  };
}

const wall = { id: 'draft-w', name: 'North', widthIn: 120, heightIn: 96, obstructions: [], backgroundColor: '#FFFFFF' };
const poster = (id: string, imageKey?: string) => ({
  id,
  name: id,
  widthIn: 18,
  heightIn: 24,
  frameWidthIn: 1,
  frameColor: '#000000',
  shape: 'rect' as const,
  ...(imageKey === undefined ? {} : { imageKey }),
});

describe('projects saved on this device', () => {
  it('holds people to the Free plan’s five projects', async () => {
    for (let i = 0; i < 5; i++) await createLocalProject(`Room ${i}`);
    await expect(createLocalProject('One too many')).rejects.toMatchObject({ code: 'limit_reached' });
    expect((await localUsage()).projects).toBe(5);
  });

  it('saves an edit through the same draft steps as the API, and allows one wall', async () => {
    const project = await createLocalProject('Living room');
    const base = await draftOf(project.id);
    const draft = {
      ...base,
      name: 'Lounge',
      walls: [wall],
      posters: [poster('draft-p')],
      placementsByWall: { [wall.id]: [{ posterId: 'draft-p', centerXIn: 60, centerYIn: 57 }] },
    };
    const result = await saveDraft(base, draft, localDraftApi(project.id));
    expect(result.error).toBeUndefined();

    const view = await localProjectView(project.id);
    expect(view.project.name).toBe('Lounge');
    expect(view.walls).toHaveLength(1);
    expect(view.placementsByWall[view.walls[0]!.id]).toEqual([{ posterId: view.posters[0]!.id, centerXIn: 60, centerYIn: 57 }]);

    await expect(localDraftApi(project.id).addWall({ name: 'South', widthIn: 100, heightIn: 90 })).rejects.toMatchObject({
      code: 'limit_reached',
    });
  });

  it('counts uploaded images across projects and frees the ones no project keeps', async () => {
    const keys: string[] = [];
    for (let i = 0; i < 5; i++) keys.push(await uploadLocalImage(picture(), keys));
    await expect(uploadLocalImage(picture(), keys)).rejects.toMatchObject({ code: 'limit_reached' });

    await releaseLocalImages(keys.slice(0, 2));
    expect((await localUsage()).images).toBe(2);
  });

  it('round-trips a project through an exported file, pictures and wall photo included', async () => {
    const project = await createLocalProject('Hall');
    const imageKey = await uploadLocalImage(picture(), []);
    const base = await draftOf(project.id);
    await saveDraft(base, { ...base, walls: [wall], posters: [poster('draft-p', imageKey)] }, localDraftApi(project.id));
    const saved = await localProjectView(project.id);
    await setLocalWallPhoto(project.id, saved.walls[0]!.id, picture());

    const blob = await writeProjectFile(await localProjectBundle(project.id));
    const bundle = await readProjectFile(new File([blob], 'hall.poster-walls.json', { type: 'application/json' }));
    expect(bundle.images.size).toBe(2);

    const imported = await importLocalBundle(bundle);
    expect(imported.id).not.toBe(project.id);
    expect(imported.posters[0]!.imageKey).not.toBe(imageKey);
    expect(imported.posters[0]!.imageKey).toMatch(/^local\//);
    expect(Object.values(imported.wallPhotos)).toHaveLength(1);
    expect((await localUsage()).images).toBe(2);
  });

  it('refuses an imported project bigger than the Free plan allows', async () => {
    const project = await createLocalProject('Pro room');
    const bundle = await localProjectBundle(project.id);
    await expect(importLocalBundle({ ...bundle, walls: [wall, { ...wall, id: 'w2' }] })).rejects.toMatchObject({
      code: 'limit_reached',
    });
  });

  it('copies a draft into a new project on the device', async () => {
    const project = await createLocalProject('Study');
    const copy = await copyLocalProject({ ...(await draftOf(project.id)), walls: [wall] }, 'Study (copy)');
    expect((await listLocalProjects()).map((p) => p.name).sort()).toEqual(['Study', 'Study (copy)']);
    expect(copy.walls).toEqual([wall]);
  });
});

describe('reading a project file', () => {
  it('names a file that is not a project file', async () => {
    await expect(readProjectFile(new File(['not json'], 'notes.txt'))).rejects.toThrow("notes.txt isn't a Poster Walls project file.");
  });

  it('says what is wrong with a project file whose pictures are missing', async () => {
    const file = {
      format: 'poster-walls-project',
      formatVersion: 1,
      exportedAt: '2026-12-28T00:00:00.000Z',
      project: { name: 'Hall', walls: [], posters: [poster('p', 'local/missing')], placementsByWall: {}, wallPhotos: {} },
      images: {},
    };
    await expect(readProjectFile(new File([JSON.stringify(file)], 'hall.json'))).rejects.toThrow(
      "A poster's picture is missing from the file.",
    );
  });
});
