import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ProjectDraft } from './ProjectDraft.js';
import { useDraftHistory } from './useDraftHistory.js';

const start: ProjectDraft = {
  name: 'Hall',
  visibility: 'private',
  version: 1,
  walls: [],
  posters: [],
  placementsByWall: {},
};

describe('useDraftHistory', () => {
  it('undoes changes one at a time back to where editing started', () => {
    const { result } = renderHook(() => useDraftHistory());
    act(() => result.current.start(start));
    act(() => result.current.change((d) => ({ ...d, name: 'Hall 2' })));
    act(() => result.current.change((d) => ({ ...d, name: 'Hall 3' })));
    expect(result.current.draft?.name).toBe('Hall 3');

    act(() => result.current.undo());
    expect(result.current.draft?.name).toBe('Hall 2');
    act(() => result.current.undo());
    act(() => result.current.undo());
    expect(result.current.draft?.name).toBe('Hall');
    expect(result.current.canUndo).toBe(false);
  });

  it('undoes changes that share a merge key in a row as one step', () => {
    const { result } = renderHook(() => useDraftHistory());
    act(() => result.current.start(start));
    for (const name of ['a', 'b', 'c']) act(() => result.current.change((d) => ({ ...d, name }), 'colour'));
    act(() => result.current.undo());
    expect(result.current.draft?.name).toBe('Hall');
  });
});
