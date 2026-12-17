import type { ReactNode } from 'react';

export interface EditBarProps {
  dirty: boolean;
  busy: 'save' | 'copy' | null;
  canUndo: boolean;
  error: ReactNode;
  defaultCopyName: string;
  onUndo: () => void;
  onSave: () => void;
  onCancel: () => void;
  onSaveAsNew: (name: string) => void;
}
