import { type LengthMode, formatLength } from '@pwe/layout-engine';
import { useState } from 'react';
import { Link } from 'react-router';
import { useScreenView } from '../analytics.js';
import type { ProjectView } from '../api/ProjectView.js';
import { ExportProject } from '../components/ExportProject.js';
import { FinishedWallPhoto } from '../components/FinishedWallPhoto.js';
import { KeepYourWork } from '../components/KeepYourWork.js';
import { isLocalProjectId } from '../local/localProjects.js';
import { PrintDialog } from '../components/PrintDialog.js';
import { ReportProjectLink } from '../components/ReportProjectLink.js';
import { UnpublishProject } from '../components/UnpublishProject.js';
import { WallCanvas } from '../components/WallCanvas.js';
import type { OwnerViewActions } from './OwnerViewActions.js';

const VIEWPORT = { width: 1400, height: 900, padding: 40 };

/**
 * Read-only rendering of a project: a public wall for visitors, and the first
 * view of their own project for owners, who get Edit and Print as well.
 *
 * Shares WallCanvas with the editor so a wall looks exactly as its author sees it.
 */
export function ProjectViewer({ view, owner }: { view: ProjectView; owner?: OwnerViewActions }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [lengthMode, setLengthMode] = useState<LengthMode>('inches');
  const [printOpen, setPrintOpen] = useState(false);
  useScreenView(owner === undefined ? 'project_viewer' : 'project_owner_view');

  const walls = view.walls;
  const active = walls.find((w) => w.id === selected) ?? walls[0];
  const placements = active === undefined ? [] : (view.placementsByWall[active.id] ?? []);
  const placedPosterIds = new Set(placements.map((p) => p.posterId));
  const placedPosters = view.posters.filter((p) => placedPosterIds.has(p.id));
  const local = isLocalProjectId(view.project.id);

  return (
    <div className="page">
      {owner !== undefined && (
        <p style={{ marginTop: 0 }}>
          <Link to="/projects">← All projects</Link>
        </p>
      )}
      <div className="pagehead">
        <div>
          <h1>{view.project.name}</h1>
          <span className="muted">
            {owner === undefined
              ? 'A public wall — you are viewing, not editing.'
              : `${local ? 'Saved on this device' : view.project.visibility === 'public' ? 'Public project' : 'Private project'}. Press Edit to make changes.`}
          </span>
        </div>
        {owner === undefined ? (
          <div className="pagehead__actions">
            {view.canUnpublish && <UnpublishProject projectId={view.project.id} projectName={view.project.name} />}
            <Link to="/">Browse more walls →</Link>
          </div>
        ) : (
          <div className="pagehead__actions">
            {owner.exportable && <ExportProject view={view} />}
            <button
              type="button"
              className="btn--small"
              disabled={view.walls.length === 0}
              onClick={() => setPrintOpen(true)}
            >
              Print
            </button>
            {owner.editBlockedReason === undefined && (
              <button
                type="button"
                className="btn--primary btn--small"
                disabled={owner.isStartingEdit}
                onClick={owner.onEdit}
              >
                {owner.isStartingEdit ? 'Opening…' : 'Edit'}
              </button>
            )}
          </div>
        )}
      </div>
      {owner === undefined && view.project.visibility === 'private' && (
        <p className="notice" role="status">
          Unpublished. This project is private now and no longer shows in public browse.
        </p>
      )}
      {owner !== undefined && local && <KeepYourWork scope="project" />}
      {owner?.editBlockedReason !== undefined && (
        <p className="notice" role="status">{owner.editBlockedReason}</p>
      )}
      {owner !== undefined && printOpen && (
        <PrintDialog
          onPrint={(choices) => owner.onPrint(choices, lengthMode)}
          onClose={() => setPrintOpen(false)}
        />
      )}

      {walls.length === 0 ? (
        <div className="empty">
          {owner === undefined ? 'This project has no walls yet.' : 'No walls yet. Press Edit to add one.'}
        </div>
      ) : (
        <>
          <div className="stagebar" style={{ marginBottom: 12 }}>
            {walls.length > 1 &&
              walls.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  className="btn--small btn--tab"
                  aria-pressed={active?.id === w.id}
                  onClick={() => setSelected(w.id)}
                >
                  {w.name}
                </button>
              ))}

            {active !== undefined && (
              <span className="muted">
                {formatLength(active.widthIn, lengthMode)} ×{' '}
                {formatLength(active.heightIn, lengthMode)}
              </span>
            )}

            <button
              type="button"
              className="btn--small btn--tab"
              aria-pressed={lengthMode === 'feet-inches'}
              onClick={() =>
                setLengthMode(lengthMode === 'inches' ? 'feet-inches' : 'inches')
              }
            >
              {lengthMode === 'inches' ? 'Feet & inches' : 'Inches'}
            </button>
          </div>

          {active !== undefined && (
            <div className="stage" style={{ aspectRatio: '14 / 9' }}>
              <WallCanvas
                wall={active}
                posters={view.posters}
                placements={placements}
                viewport={VIEWPORT}
                lengthMode={lengthMode}
                readOnly
                onMove={() => undefined}
              />
            </div>
          )}

          {active !== undefined && (
            <FinishedWallPhoto
              key={active.id}
              projectId={view.project.id}
              wall={active}
              photo={view.wallPhotos[active.id]}
              canChange={owner !== undefined && owner.editBlockedReason === undefined}
              isPublic={view.project.visibility === 'public'}
            />
          )}

          {placedPosters.length > 0 && (
            <>
              <h3 style={{ marginTop: 24 }}>Posters on this wall</h3>
              <ul className="list">
                {placedPosters.map((p) => (
                  <li className="item" key={p.id}>
                    <span
                      className="swatch"
                      style={{ background: p.frameColor }}
                      aria-hidden="true"
                    />
                    <span className="item__name">{p.name}</span>
                    <span className="muted">
                      {formatLength(p.widthIn, lengthMode)} ×{' '}
                      {formatLength(p.heightIn, lengthMode)}
                      {p.frameWidthIn > 0 &&
                        ` · ${formatLength(p.frameWidthIn, lengthMode)} frame`}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {owner === undefined && view.project.visibility === 'public' && (
        <ReportProjectLink projectId={view.project.id} projectName={view.project.name} />
      )}
    </div>
  );
}
