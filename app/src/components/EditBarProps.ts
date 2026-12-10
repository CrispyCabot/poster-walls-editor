export interface EditBarProps {
  dirty: boolean;
  busy: 'save' | 'copy' | null;
  canUndo: boolean;
  error: string | null;
  defaultCopyName: string;
  onUndo: () => void;
  onSave: () => void;
  onCancel: () => void;
  onSaveAsNew: (name: string) => void;
}
