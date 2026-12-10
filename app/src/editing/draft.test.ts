import type { Poster, Wall } from '@pwe/shared';
import { describe, expect, it } from 'vitest';
import type { DraftApi } from './DraftApi.js';
import { isDirty, newDraftId, saveDraft } from './draft.js';
import type { ProjectDraft } from './ProjectDraft.js';

const wall = (id: string, name = id): Wall => ({
  id,
  name,
  widthIn: 120,
  heightIn: 96,
  obstructions: [],
  backgroundColor: '#FFFFFF',
});

const poster = (id: string, imageKey?: string): Poster => ({
  id,
  name: id,
  widthIn: 18,
  heightIn: 24,
  frameWidthIn: 1,
  frameColor: '#000000',
  shape: 'rect',
  ...(imageKey === undefined ? {} : { imageKey }),
});

const base: ProjectDraft = {
  name: 'Living room',
  visibility: 'private',
  version: 3,
  walls: [wall('w1'), wall('w2')],
  posters: [poster('p1', 'img-a'), poster('p2')],
  placementsByWall: {
    w1: [{ posterId: 'p1', centerXIn: 30, centerYIn: 57 }],
    w2: [],
  },
};

function recordingApi(failOn?: string) {
  const calls: string[] = [];
  let next = 0;
  const record = (call: string) => {
    calls.push(call);
    if (call === failOn) throw new Error('offline');
  };
  const api: DraftApi = {
    updateProject: async (patch) => {
      record(`updateProject ${patch.name} v${patch.version}`);
      return patch.version + 1;
    },
    addWall: async (input) => {
      record(`addWall ${input.name}`);
      return { id: `server-w${++next}`, ...input, obstructions: [], backgroundColor: '#FFFFFF' } as Wall;
    },
    updateWall: async (id, input) => {
      record(`updateWall ${id} ${input.name}`);
      return { id, ...input } as Wall;
    },
    removeWall: async (id) => record(`removeWall ${id}`),
    addPoster: async (input) => {
      record(`addPoster ${input.name}`);
      return { ...poster(`server-p${++next}`), ...input } as Poster;
    },
    updatePoster: async (id, input) => {
      record(`updatePoster ${id}`);
      return { id, ...input } as Poster;
    },
    removePoster: async (id) => record(`removePoster ${id}`),
    putPlacements: async (wallId, placements) =>
      record(`putPlacements ${wallId} ${placements.map((p) => p.posterId).join(',')}`),
  };
  return { api, calls };
}

describe('isDirty', () => {
  it('is false for an untouched copy and true after any change', () => {
    const copy = structuredClone(base);
    expect(isDirty(base, copy)).toBe(false);
    expect(isDirty(base, { ...copy, name: 'Den' })).toBe(true);
    expect(
      isDirty(base, { ...copy, placementsByWall: { ...copy.placementsByWall, w1: [{ posterId: 'p1', centerXIn: 31, centerYIn: 57 }] } }),
    ).toBe(true);
    expect(isDirty(base, { ...copy, posters: [poster('p1', 'img-b'), poster('p2')] })).toBe(true);
  });
});

describe('saveDraft', () => {
  it('saves nothing when nothing changed', async () => {
    const { api, calls } = recordingApi();
    const result = await saveDraft(base, structuredClone(base), api);
    expect(calls).toEqual([]);
    expect(result.error).toBeUndefined();
  });

  it('sends new walls and posters first and points placements at their new ids', async () => {
    const wallId = newDraftId();
    const posterId = newDraftId();
    const draft: ProjectDraft = {
      ...base,
      name: 'Den',
      walls: [wall('w1'), wall(wallId, 'East')],
      posters: [...base.posters, poster(posterId)],
      placementsByWall: { w1: base.placementsByWall.w1!, [wallId]: [{ posterId, centerXIn: 10, centerYIn: 10 }] },
    };
    const { api, calls } = recordingApi();
    const result = await saveDraft(base, draft, api);

    expect(calls).toEqual([
      'updateProject Den v3',
      'removeWall w2',
      'addWall East',
      'addPoster ' + posterId,
      'putPlacements server-w1 server-p2',
    ]);
    expect(result.error).toBeUndefined();
    expect(result.saved.version).toBe(4);
    expect(result.draft.walls.map((w) => w.id)).toEqual(['w1', 'server-w1']);
  });

  it('removes a poster last when another poster takes over its image', async () => {
    const draft: ProjectDraft = {
      ...base,
      posters: [poster('p2', 'img-a')],
      placementsByWall: { w1: [], w2: [] },
    };
    const { api, calls } = recordingApi();
    await saveDraft(base, draft, api);
    expect(calls).toEqual(['updatePoster p2', 'putPlacements w1 ', 'removePoster p1']);
  });

  it('can carry on from where a failed save stopped', async () => {
    const draft: ProjectDraft = {
      ...base,
      walls: [wall('w1', 'North'), wall('w2', 'South')],
      placementsByWall: { ...base.placementsByWall, w2: [{ posterId: 'p2', centerXIn: 50, centerYIn: 50 }] },
    };
    const failing = recordingApi('updateWall w2 South');
    const first = await saveDraft(base, draft, failing.api);
    expect(first.error).toBeInstanceOf(Error);
    expect(isDirty(first.saved, first.draft)).toBe(true);

    const retry = recordingApi();
    const second = await saveDraft(first.saved, first.draft, retry.api);
    expect(retry.calls).toEqual(['updateWall w2 South', 'putPlacements w2 p2']);
    expect(isDirty(second.saved, second.draft)).toBe(false);
  });
});
