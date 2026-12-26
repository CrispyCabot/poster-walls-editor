import { useState } from 'react';
import { logEvent } from '../analytics.js';
import { useRemoveWallPhoto, useSetWallPhoto } from '../api/queries.js';
import { isNativeApp } from '../platform.js';
import { GalleryImageButton } from './GalleryImageButton.js';
import type { WallPhotoControlsProps } from './WallPhotoControlsProps.js';

export function WallPhotoControls({ projectId, wallId, hasPhoto, isPublic }: WallPhotoControlsProps) {
  const setPhoto = useSetWallPhoto(projectId);
  const removePhoto = useRemoveWallPhoto(projectId);
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  const busy = setPhoto.isPending || removePhoto.isPending;
  const pickerId = `wall-photo-${wallId}`;
  const pickerLabel = setPhoto.isPending ? 'Uploading…' : hasPhoto ? 'Replace photo' : 'Add a photo';

  function upload(file: File | null) {
    if (file === null) return;
    removePhoto.reset();
    setPhoto.mutate(
      { wallId, file },
      { onSuccess: () => logEvent('wall_photo_added', { replaced: hasPhoto ? 'yes' : 'no' }) },
    );
  }

  function remove() {
    setPhoto.reset();
    removePhoto.mutate(wallId, {
      onSuccess: () => {
        setConfirmingRemove(false);
        logEvent('wall_photo_removed', {});
      },
    });
  }

  return (
    <>
      <div className="wallphoto__actions">
        {isNativeApp ? (
          <GalleryImageButton id={pickerId} label={pickerLabel} disabled={busy} onFileChange={upload} />
        ) : (
          <span className="filefield">
            <input
              id={pickerId}
              className="filefield__input"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              disabled={busy}
              onChange={(e) => {
                upload(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
            <label className="filebtn" htmlFor={pickerId}>
              {pickerLabel}
            </label>
          </span>
        )}
        {hasPhoto &&
          (confirmingRemove ? (
            <>
              <span className="muted">Remove this photo?</span>
              <button type="button" className="btn--danger btn--small" disabled={busy} onClick={remove}>
                {removePhoto.isPending ? 'Removing…' : 'Remove'}
              </button>
              <button type="button" className="btn--small" disabled={busy} onClick={() => setConfirmingRemove(false)}>
                Keep
              </button>
            </>
          ) : (
            <button type="button" className="btn--small" disabled={busy} onClick={() => setConfirmingRemove(true)}>
              Remove photo
            </button>
          ))}
      </div>
      {isPublic && <p className="muted">Visitors to this public project see the photo too.</p>}
      {setPhoto.error !== null && (
        <p className="notice notice--alert" role="alert">Could not add the photo. {setPhoto.error.message}</p>
      )}
      {removePhoto.error !== null && (
        <p className="notice notice--alert" role="alert">Could not remove the photo. {removePhoto.error.message}</p>
      )}
    </>
  );
}
