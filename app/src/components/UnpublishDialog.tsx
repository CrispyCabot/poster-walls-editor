import { useEffect, useRef } from 'react';
import type { UnpublishDialogProps } from './UnpublishDialogProps.js';

export function UnpublishDialog({ projectName, isUnpublishing, onUnpublish, onCancel }: UnpublishDialogProps) {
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
      aria-labelledby="unpublish-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      <h3 id="unpublish-title">Unpublish “{projectName}”?</h3>
      <p>
        The project becomes private: it leaves public browse and visitors can no longer open it. Nothing in it is
        deleted, and its owner can make it public again.
      </p>
      <div className="dialog__actions">
        <span className="stagebar__spacer" />
        <button type="button" className="btn--danger" disabled={isUnpublishing} onClick={onUnpublish}>
          {isUnpublishing ? 'Unpublishing…' : 'Unpublish'}
        </button>
        <button type="button" className="btn--primary" autoFocus onClick={onCancel}>
          Keep public
        </button>
      </div>
    </dialog>
  );
}
