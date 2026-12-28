import type { ReactNode } from 'react';

export interface StartProjectProps {
  onCreate: (name: string) => void;
  isPending: boolean;
  /** Set when no more projects fit, saying why. */
  limitNote: ReactNode;
}
