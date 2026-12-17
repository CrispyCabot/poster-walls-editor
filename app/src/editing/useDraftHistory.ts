import { useCallback, useState } from 'react';
import type { HistoryStep } from './HistoryStep.js';
import type { ProjectDraft } from './ProjectDraft.js';

const MAX_STEPS = 200;

/** The draft and every earlier state of it this edit session, newest last. */
export function useDraftHistory() {
  const [history, setHistory] = useState<HistoryStep[]>([]);

  const start = useCallback((draft: ProjectDraft) => setHistory([{ draft }]), []);
  const stop = useCallback(() => setHistory([]), []);
  // Changes sharing a mergeKey in a row, like dragging through a colour picker, undo as one step.
  const change = useCallback(
    (edit: (draft: ProjectDraft) => ProjectDraft, mergeKey?: string) =>
      setHistory((h) => {
        const last = h[h.length - 1];
        if (last === undefined) return h;
        const step = { draft: edit(last.draft), ...(mergeKey === undefined ? {} : { mergeKey }) };
        if (mergeKey !== undefined && last.mergeKey === mergeKey && h.length > 1) return [...h.slice(0, -1), step];
        return [...h, step].slice(-MAX_STEPS);
      }),
    [],
  );
  const undo = useCallback(() => setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h)), []);

  return {
    draft: history[history.length - 1]?.draft ?? null,
    canUndo: history.length > 1,
    start,
    stop,
    change,
    undo,
  };
}
