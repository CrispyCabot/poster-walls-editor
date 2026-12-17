import { posterImageUrl } from '../images/posterImageUrl.js';
import { fitToViewport, outerSize, wallToScreen } from '@pwe/layout-engine';
import type { Obstruction, ProjectPreview } from '@pwe/shared';
import { Link } from 'react-router';
import { PosterShape } from './PosterShape.js';

const THUMB = { width: 320, height: 200, padding: 10 };

const OBSTRUCTION_FILL: Record<Obstruction['kind'], string> = {
  door: 'var(--obstruction-door)',
  window: 'var(--obstruction-window)',
  outlet: 'var(--obstruction-outlet)',
  generic: 'var(--obstruction-generic)',
};

/**
 * A small, non-interactive rendering of a project's first wall.
 *
 * Deliberately not WallCanvas: that component owns dragging, snapping, and
 * pointer capture, none of which a thumbnail wants. Sharing it would mean
 * threading "is this interactive" through every branch of it.
 */
function Thumbnail({ preview }: { preview: ProjectPreview }) {
  const { wall } = preview;

  if (wall === null) {
    return <div className="card__thumb card__thumb--empty">No wall yet</div>;
  }

  const size = { width: wall.widthIn, height: wall.heightIn };
  const fit = fitToViewport(size, THUMB);
  const topLeft = wallToScreen({ x: 0, y: wall.heightIn }, size, fit);
  const byId = new Map(preview.posters.map((p) => [p.id, p]));

  return (
    <svg
      className="card__thumb"
      viewBox={`0 0 ${THUMB.width} ${THUMB.height}`}
      role="img"
      aria-label={`${wall.name}: ${preview.placements.length} posters on a ${wall.widthIn} by ${wall.heightIn} inch wall`}
    >
      <rect
        x={topLeft.x}
        y={topLeft.y}
        width={wall.widthIn * fit.scale}
        height={wall.heightIn * fit.scale}
        fill={wall.backgroundColor}
        stroke="var(--canvas-edge)"
        strokeWidth={1}
      />

      {/* Obstructions first, so posters sit on top of them as they do on the
          real wall. Omitting these made a wall with a door look empty. */}
      {wall.obstructions.map((o) => {
        const corner = wallToScreen({ x: o.xIn, y: o.yIn + o.heightIn }, size, fit);
        return (
          <rect
            key={o.id}
            x={corner.x}
            y={corner.y}
            width={o.widthIn * fit.scale}
            height={o.heightIn * fit.scale}
            fill={OBSTRUCTION_FILL[o.kind]}
            stroke="var(--obstruction-edge)"
            strokeWidth={0.5}
          />
        );
      })}

      {preview.placements.map((placement) => {
        const poster = byId.get(placement.posterId);
        if (poster === undefined) return null;

        const outer = outerSize({
          width: poster.widthIn,
          height: poster.heightIn,
          frameWidth: poster.frameWidthIn,
        });
        const corner = wallToScreen(
          {
            x: placement.centerXIn - outer.width / 2,
            y: placement.centerYIn + outer.height / 2,
          },
          size,
          fit,
        );
        const w = outer.width * fit.scale;
        const h = outer.height * fit.scale;
        const inset = poster.frameWidthIn * fit.scale;
        const href =
          poster.imageKey === undefined
            ? undefined
            : posterImageUrl(poster.imageKey);

        return (
          <g key={placement.posterId}>
            <PosterShape
              poster={poster}
              x={corner.x}
              y={corner.y}
              width={w}
              height={h}
              inset={inset}
              href={href}
              clipId={`thumb-${preview.id}-${placement.posterId}`}
              outlineColor="var(--poster-outline)"
              outlineWidth={0.5}
              // Names are illegible at card size and just add noise.
              showName={false}
            />
          </g>
        );
      })}
    </svg>
  );
}

export interface ProjectCardProps {
  preview: ProjectPreview;
  /** Owner-only controls are hidden when browsing someone else's work. */
  onDelete?: (projectId: string) => void;
  /** Over the plan's project limit: viewable and deletable only. */
  readOnly?: boolean;
}

export function ProjectCard({ preview, onDelete, readOnly = false }: ProjectCardProps) {
  const posterCount = preview.placements.length;

  return (
    <article className="projectcard">
      <Link to={`/projects/${preview.id}`} className="projectcard__link">
        <Thumbnail preview={preview} />
      </Link>

      <div className="projectcard__foot">
        <span className="projectcard__meta">
          <Link to={`/projects/${preview.id}`} className="projectcard__name">
            {preview.name}
          </Link>
          <span className="muted">
            {preview.wall === null
              ? 'No wall yet'
              : `${preview.wall.widthIn}" × ${preview.wall.heightIn}"`}
            {' · '}
            {posterCount} {posterCount === 1 ? 'poster' : 'posters'}
            {readOnly && ' · Read-only'}
          </span>
        </span>

        {onDelete !== undefined && (
          <button
            type="button"
            className="btn--danger"
            aria-label={`Delete ${preview.name}`}
            onClick={() => onDelete(preview.id)}
          >
            ✕
          </button>
        )}
      </div>
    </article>
  );
}
