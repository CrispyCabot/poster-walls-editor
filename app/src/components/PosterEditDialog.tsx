import { posterImageUrl } from '../images/posterImageUrl.js';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { isLimitError } from '../api/client.js';
import { PosterFields } from './PosterFields.js';
import type { PosterEditDialogProps } from './PosterEditDialogProps.js';
import { parsePosterForm, posterFormFrom } from './posterForm.js';

export function PosterEditDialog({ poster, onSave, onUpload, upgradeHint, onDelete, onClose }: PosterEditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState(() => posterFormFrom(poster));
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReactNode>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = parsePosterForm(values);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }

    setBusy(true);
    try {
      const imageKey = file === null ? poster.imageKey : await onUpload(file);
      await onSave({ ...parsed.poster, ...(imageKey === undefined ? {} : { imageKey }) });
      dialogRef.current?.close();
    } catch (err) {
      setError(
        <>
          Could not save the poster. {(err as Error).message}
          {isLimitError(err) && upgradeHint}
        </>,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby="poster-edit-title"
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSubmit(e)}>
        <h3 id="poster-edit-title">Edit {poster.name}</h3>

        {poster.imageKey !== undefined && (
          <img
            className="dialog__preview"
            src={posterImageUrl(poster.imageKey)}
            alt=""
          />
        )}

        <div className="fields">
          <PosterFields
            idPrefix="edit-poster"
            values={values}
            onChange={setValues}
            file={file}
            onFileChange={setFile}
            imageLabel="Image"
            emptyFileLabel={poster.imageKey === undefined ? 'Add an image' : 'Replace image'}
          />
        </div>

        {error !== null && (
          <p className="notice notice--alert" role="alert">{error}</p>
        )}

        <div className="dialog__actions">
          <button
            type="button"
            className="btn--danger"
            disabled={busy}
            onClick={() => {
              onDelete();
              dialogRef.current?.close();
            }}
          >
            Delete poster
          </button>
          <span className="stagebar__spacer" />
          <button type="button" disabled={busy} onClick={() => dialogRef.current?.close()}>
            Cancel
          </button>
          <button type="submit" className="btn--primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
