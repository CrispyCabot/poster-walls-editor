import { cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useUndoShortcut } from './useUndoShortcut.js';

afterEach(cleanup);

describe('useUndoShortcut', () => {
  it('undoes on Ctrl+Z and Cmd+Z but leaves text fields and redo alone', () => {
    const undo = vi.fn();
    renderHook(() => useUndoShortcut(true, undo));

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true, shiftKey: true });
    const input = document.createElement('input');
    document.body.append(input);
    fireEvent.keyDown(input, { key: 'z', ctrlKey: true });
    input.remove();

    expect(undo).toHaveBeenCalledTimes(2);
  });

  it('does nothing while turned off', () => {
    const undo = vi.fn();
    renderHook(() => useUndoShortcut(false, undo));
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(undo).not.toHaveBeenCalled();
  });
});
