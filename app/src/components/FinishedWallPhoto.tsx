import { posterImageUrl } from '../images/posterImageUrl.js';
import type { FinishedWallPhotoProps } from './FinishedWallPhotoProps.js';
import { WallPhotoControls } from './WallPhotoControls.js';

const addedOn = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });

/** The real wall once it's hung, kept under the plan it came from. */
export function FinishedWallPhoto({ projectId, wall, photo, canChange, isPublic }: FinishedWallPhotoProps) {
  if (photo === undefined && !canChange) return null;

  return (
    <section className="wallphoto">
      <h3>Finished wall</h3>
      {photo === undefined ? (
        <p className="muted">Once everything is hung, add a photo of the real wall to keep it beside the plan.</p>
      ) : (
        <figure className="wallphoto__figure">
          <img src={posterImageUrl(photo.imageKey)} alt={`${wall.name} after hanging`} />
          <figcaption className="muted">Added {addedOn(photo.uploadedAt)}</figcaption>
        </figure>
      )}
      {canChange && <WallPhotoControls projectId={projectId} wallId={wall.id} hasPhoto={photo !== undefined} isPublic={isPublic} />}
    </section>
  );
}
