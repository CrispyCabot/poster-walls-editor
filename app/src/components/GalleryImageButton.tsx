import { useState } from 'react';
import { chooseGalleryImage } from '../gallery/chooseGalleryImage.js';
import type { GalleryImageButtonProps } from './GalleryImageButtonProps.js';

/** The app's stand-in for a file input: opens the phone's photo picker. */
export function GalleryImageButton({ id, label, onFileChange, disabled = false }: GalleryImageButtonProps) {
  const [error, setError] = useState<string | null>(null);

  async function choose() {
    setError(null);
    try {
      const file = await chooseGalleryImage();
      if (file !== null) onFileChange(file);
    } catch (err) {
      setError(`Could not open your photos. ${(err as Error).message}`);
    }
  }

  return (
    <>
      <button id={id} type="button" className="filebtn" disabled={disabled} onClick={() => void choose()}>
        {label}
      </button>
      {error !== null && (
        <p className="notice notice--alert" role="alert">{error}</p>
      )}
    </>
  );
}
