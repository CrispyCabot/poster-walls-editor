import type { Poster } from '@pwe/shared';
import { isNativeApp } from '../platform.js';
import { GalleryImageButton } from './GalleryImageButton.js';
import type { PosterFieldsProps } from './PosterFieldsProps.js';

export function PosterFields({
  idPrefix,
  values,
  onChange,
  file,
  onFileChange,
  imageLabel,
  emptyFileLabel,
}: PosterFieldsProps) {
  const set = (patch: Partial<typeof values>) => onChange({ ...values, ...patch });
  const fileLabel = file === null ? emptyFileLabel : file.name;

  return (
    <>
      <div className="field field--full">
        <label htmlFor={`${idPrefix}-name`}>Name</label>
        <input
          id={`${idPrefix}-name`}
          value={values.name}
          placeholder="Blade Runner"
          onChange={(e) => set({ name: e.target.value })}
        />
      </div>

      <div className="field field--num">
        <label htmlFor={`${idPrefix}-width`}>Width (in)</label>
        <input
          id={`${idPrefix}-width`}
          value={values.widthIn}
          onChange={(e) => set({ widthIn: e.target.value })}
        />
      </div>

      <div className="field field--num">
        <label htmlFor={`${idPrefix}-height`}>Height (in)</label>
        <input
          id={`${idPrefix}-height`}
          value={values.heightIn}
          onChange={(e) => set({ heightIn: e.target.value })}
        />
      </div>

      <div className="field field--num">
        <label htmlFor={`${idPrefix}-frame`}>Frame (in)</label>
        <input
          id={`${idPrefix}-frame`}
          value={values.frameWidthIn}
          onChange={(e) => set({ frameWidthIn: e.target.value })}
        />
      </div>

      <div className="field field--num">
        <label htmlFor={`${idPrefix}-color`}>Frame colour</label>
        <input
          id={`${idPrefix}-color`}
          type="color"
          value={values.frameColor}
          onChange={(e) => set({ frameColor: e.target.value })}
        />
      </div>

      <div className="field field--num">
        <label htmlFor={`${idPrefix}-shape`}>Shape</label>
        <select
          id={`${idPrefix}-shape`}
          value={values.shape}
          onChange={(e) => set({ shape: e.target.value as Poster['shape'] })}
        >
          <option value="rect">Rectangle</option>
          <option value="circle">Circle</option>
          <option value="diamond">Diamond</option>
        </select>
      </div>

      <div className="field field--full">
        <label htmlFor={`${idPrefix}-image`}>{imageLabel}</label>
        {isNativeApp ? (
          <GalleryImageButton id={`${idPrefix}-image`} label={fileLabel} onFileChange={onFileChange} />
        ) : (
          // A bare absolutely-positioned file input gets scrolled into view on focus.
          <span className="filefield filefield--block">
            <label className="filebtn" htmlFor={`${idPrefix}-image`}>
              {fileLabel}
            </label>
            <input
              id={`${idPrefix}-image`}
              className="filefield__input"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => onFileChange(e.target.files?.[0] ?? null)}
            />
          </span>
        )}
      </div>
    </>
  );
}
