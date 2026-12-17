import { useEffect, useRef } from 'react';
import type { DiscardChangesDialogProps } from './DiscardChangesDialogProps.js';

export function DiscardChangesDialog({ onDiscard, onKeepEditing }: DiscardChangesDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby="discard-title"
      onCancel={(e) => {
        e.preventDefault();
        onKeepEditing();
      }}
    >
      <h3 id="discard-title">Discard unsaved changes?</h3>
      <p>You have changes to this project that are not saved. If you continue, they will be lost.</p>
      <div className="dialog__actions">
        <span className="stagebar__spacer" />
        <button type="button" className="btn--danger" onClick={onDiscard}>
          Discard changes
        </button>
        <button type="button" className="btn--primary" autoFocus onClick={onKeepEditing}>
          Keep editing
        </button>
      </div>
    </dialog>
  );
}
