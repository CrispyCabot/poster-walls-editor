import { type LengthMode, type SnapOptions, findDuplicatePlacements, formatLength } from '@pwe/layout-engine';
import type { Obstruction, Placement } from '@pwe/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { logEvent, useScreenView } from '../analytics.js';
import {
  useAddPoster,
  useAddWall,
  useDeletePoster,
  usePlacements,
  usePosters,
  useProject,
  useProjectAccess,
  useProjectView,
  useRemoveWall,
  useSavePlacements,
  useUpdatePoster,
  useUpdateProject,
  useUpdateWall,
  useUploadImage,
} from '../api/queries.js';
import { fetchWallPicture } from '../api/fetchWallPicture.js';
import { PLAN_NAMES, countOf, megabytes } from '../api/planLabels.js';
import { useAuth } from '../auth/AuthProvider.js';
import { EditableName } from '../components/EditableName.js';
import { ObstructionForm } from '../components/ObstructionForm.js';
import { ObstructionRow } from '../components/ObstructionRow.js';
import { PosterPanel } from '../components/PosterPanel.js';
import { findPosterLocations } from '../components/posterLocations.js';
import { WallCanvas } from '../components/WallCanvas.js';
import { WallSettings } from '../components/WallSettings.js';
import { ProjectViewer } from './ProjectViewer.js';

/** Large fixed drawing surface; CSS scales it down to fit the stage. */
const VIEWPORT = { width: 1400, height: 900, padding: 40 };

export function Project() {
  const { id = '' } = useParams();
  const view = useProjectView(id);

  // One read decides everything: owners get the editor, everyone else gets the
  // read-only viewer, and a project that is neither theirs nor public 404s.
  if (view.isLoading) return <p className="notice">Loading project…</p>;
  if (view.error !== null) {
    return (
      <p className="notice notice--alert" role="alert">
        Could not open this project. {(view.error as Error).message}
      </p>
    );
  }
  if (view.data === undefined) return <p className="notice">Loading project…</p>;
  if (!view.data.isOwner) return <ProjectViewer view={view.data} />;

  return <ProjectEditor id={id} />;
}

function ProjectEditor({ id }: { id: string }) {
  const { data, isLoading, error } = useProject(id);

  const [selected, setSelected] = useState<string | null>(null);
  const [lengthMode, setLengthMode] = useState<LengthMode>('inches');
  const [showSetup, setShowSetup] = useState(false);
  const [snapOn, setSnapOn] = useState(true);
  const [highlight, setHighlight] = useState<{ posterId: string; key: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (highlight === null) return;
    // Fallback for reduced motion, where the ring has no animation to end.
    const timer = setTimeout(() => setHighlight(null), 6000);
    return () => clearTimeout(timer);
  }, [highlight]);
  useScreenView('project_editor');

  // Threshold 0 turns snapping off without changing any other behaviour.
  const snapOptions: SnapOptions = snapOn
    ? { threshold: 1.5, gridIn: 0 }
    : { threshold: 0, gridIn: 0 };

  const walls = data?.walls ?? [];
  const active = walls.find((w) => w.id === selected) ?? walls[0];

  // Shares its cache entry with the useProjectView call in Project() above, so
  // this costs no extra request — it's just the one place that has every
  // wall's placements at once, which per-wall usePlacements does not.
  const view = useProjectView(id);
  const duplicateWalls = useMemo(
    () => findDuplicatePlacements(walls, view.data?.placementsByWall ?? {}),
    [walls, view.data],
  );
  const duplicatePosterIds = useMemo(
    () => new Set(duplicateWalls.keys()),
    [duplicateWalls],
  );

  const addWall = useAddWall(id);
  const updateWall = useUpdateWall(id);
  const removeWall = useRemoveWall(id);
  const posters = usePosters(id);
  const addPoster = useAddPoster(id);
  const deletePoster = useDeletePoster(id);
  const updatePoster = useUpdatePoster(id);
  const updateProject = useUpdateProject(id);
  const { accessToken } = useAuth();
  const uploadImage = useUploadImage(id);
  const access = useProjectAccess(id);
  const placements = usePlacements(id, active?.id);
  const savePlacements = useSavePlacements(id, active?.id);

  const [wallName, setWallName] = useState('');
  const [wallWidth, setWallWidth] = useState('144');
  const [wallHeight, setWallHeight] = useState('96');

  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);

  async function handlePrintDimensions(color: boolean) {
    if (data === undefined) return;
    setPrintError(null);
    setPrinting(true);
    try {
      if (color && accessToken === null) throw new Error('Sign in again to print in color.');
      const wallPictures: Record<string, Uint8Array> = {};
      if (color) {
        const pictures = await Promise.all(walls.map((w) => fetchWallPicture(id, w.id, accessToken!)));
        walls.forEach((w, i) => {
          wallPictures[w.id] = pictures[i]!;
        });
      }
      // Loaded on demand: pdf-lib is a sizeable dependency that most visits to
      // this page never need.
      const [{ buildDimensionsPdf, dimensionsFileName }, { downloadPdf }] = await Promise.all([
        import('@pwe/print'),
        import('../print/downloadPdf.js'),
      ]);
      const bytes = await buildDimensionsPdf(
        walls,
        posterList,
        view.data?.placementsByWall ?? {},
        lengthMode,
        { wallPictures },
      );
      downloadPdf(bytes, dimensionsFileName(data.project.name, color));
      logEvent('dimensions_printed', { length_mode: lengthMode, color: color ? 'yes' : 'no' });
    } catch (err) {
      setPrintError(`Could not generate the PDF. ${(err as Error).message}`);
    } finally {
      setPrinting(false);
    }
  }

  if (isLoading) return <p className="notice">Loading project…</p>;
  if (error) {
    return (
      <p className="notice notice--alert" role="alert">
        Could not load this project. {(error as Error).message}
      </p>
    );
  }

  const posterList = posters.data?.posters ?? [];
  const current = placements.data?.placements ?? [];
  const placedIds = new Set(current.map((p) => p.posterId));
  const locations = findPosterLocations(walls, {
    ...view.data?.placementsByWall,
    ...(active === undefined || placements.data === undefined ? {} : { [active.id]: current }),
  });

  const selectWall = (wallId: string) => {
    setSelected(wallId);
    setHighlight(null);
  };

  const writePlacements = (next: Placement[]) => savePlacements.mutate(next);

  const plan = access.data;
  const planName = plan === undefined ? '' : PLAN_NAMES[plan.plan];
  const projectReadOnly = plan?.readOnly === true;
  const readOnlyWalls = new Set(plan?.readOnlyWallIds ?? []);
  const wallsFull = plan !== undefined && walls.length >= plan.limits.wallsPerProject;
  const postersFull = plan !== undefined && posterList.length >= plan.limits.postersPerProject;
  const failure = [addWall, updateWall, removeWall, addPoster, updatePoster, deletePoster, savePlacements]
    .map((m) => m.error)
    .find((e) => e !== null);

  const replaceWall = (
    patch: Partial<{
      name: string;
      widthIn: number;
      heightIn: number;
      backgroundColor: string;
      obstructions: Obstruction[];
    }>,
    onSaved?: () => void,
  ) => {
    if (active === undefined) return;
    updateWall.mutate(
      {
        wallId: active.id,
        wall: {
          name: patch.name ?? active.name,
          widthIn: patch.widthIn ?? active.widthIn,
          heightIn: patch.heightIn ?? active.heightIn,
          obstructions: patch.obstructions ?? active.obstructions,
          backgroundColor: patch.backgroundColor ?? active.backgroundColor,
        },
      },
      { onSuccess: () => onSaved?.() },
    );
  };

  return (
    <div className="workspace">
      <aside className="workspace__side">
        <p style={{ marginTop: 0 }}>
          <Link to="/projects">← All projects</Link>
        </p>
        {data !== undefined && (
          <EditableName
            ariaLabel="Project name"
            value={data.project.name}
            isSaving={updateProject.isPending}
            error={
              updateProject.error === null
                ? null
                : `Could not rename. ${(updateProject.error as Error).message}`
            }
            onSave={(name) =>
              updateProject.mutate({
                name,
                visibility: data.project.visibility,
                version: data.project.version,
              })
            }
          />
        )}

        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn--small"
            disabled={printing || walls.length === 0}
            onClick={() => void handlePrintDimensions(false)}
          >
            {printing ? 'Preparing PDF…' : 'Print dimensions'}
          </button>
          <button
            type="button"
            className="btn--small"
            disabled={printing || walls.length === 0}
            onClick={() => void handlePrintDimensions(true)}
          >
            Print in color
          </button>
        </div>
        {printError !== null && (
          <p className="notice notice--alert" role="alert">{printError}</p>
        )}

        {projectReadOnly && (
          <p className="notice" role="status">
            This project is read-only because your account has more projects than the {planName} plan
            allows. It can still be viewed, printed and deleted.
          </p>
        )}
        {failure !== undefined && (
          <p className="notice notice--alert" role="alert">{(failure as Error).message}</p>
        )}

        <h3 style={{ marginTop: 20 }}>Walls</h3>
        {plan !== undefined && (
          <p className="muted">{countOf(walls.length, plan.limits.wallsPerProject, plan.limits.wallsPerProject === 1 ? 'wall' : 'walls')}</p>
        )}
        {walls.length === 0 ? (
          <p className="muted">Add a wall to start.</p>
        ) : (
          <ul className="list">
            {walls.map((w) => (
              <li className="item" key={w.id}>
                <button
                  type="button"
                  className="btn--tab btn--small"
                  aria-pressed={active?.id === w.id}
                  onClick={() => selectWall(w.id)}
                >
                  {w.name}
                </button>
                <span className="item__name muted">
                  {formatLength(w.widthIn, lengthMode)} × {formatLength(w.heightIn, lengthMode)}
                  {readOnlyWalls.has(w.id) && ' · Read-only'}
                </span>
                <button
                  type="button"
                  className="btn--danger"
                  aria-label={`Delete ${w.name}`}
                  onClick={() => removeWall.mutate(w.id)}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}

        {projectReadOnly ? null : wallsFull ? (
          <p className="notice">
            The {planName} plan allows {plan.limits.wallsPerProject}{' '}
            {plan.limits.wallsPerProject === 1 ? 'wall per project' : 'walls per project'}. Start a new
            project for another wall.
          </p>
        ) : (
          <form
            className="card"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              const w = Number(wallWidth);
              const h = Number(wallHeight);
              if (wallName.trim() === '' || !(w > 0) || !(h > 0)) return;
              addWall.mutate({ name: wallName.trim(), widthIn: w, heightIn: h });
              setWallName('');
            }}
          >
            <h3>Add a wall</h3>
            <div className="fields">
              <div className="field field--full">
                <label htmlFor="wall-name">Name</label>
                <input
                  id="wall-name"
                  value={wallName}
                  placeholder="North wall"
                  onChange={(e) => setWallName(e.target.value)}
                />
              </div>
              <div className="field field--num">
                <label htmlFor="wall-width">Width (in)</label>
                <input id="wall-width" value={wallWidth} onChange={(e) => setWallWidth(e.target.value)} />
              </div>
              <div className="field field--num">
                <label htmlFor="wall-height">Height (in)</label>
                <input id="wall-height" value={wallHeight} onChange={(e) => setWallHeight(e.target.value)} />
              </div>
              <button type="submit" className="btn--primary btn--small" disabled={addWall.isPending}>
                Add wall
              </button>
            </div>
          </form>
        )}

        {active !== undefined && (
          <WallSettings
            key={active.id}
            wall={active}
            posters={posterList}
            placements={current}
            isSaving={updateWall.isPending}
            onSave={(next) => replaceWall(next)}
            onReflow={writePlacements}
          />
        )}

        {active !== undefined && (
          <div style={{ marginTop: 20 }}>
            <PosterPanel
              posters={posterList}
              placedIds={placedIds}
              locations={locations}
              duplicateWalls={duplicateWalls}
              lengthMode={lengthMode}
              isAdding={addPoster.isPending}
              onAdd={(poster) => addPoster.mutate(poster)}
              onDelete={(posterId) => {
                deletePoster.mutate(posterId);
                writePlacements(current.filter((p) => p.posterId !== posterId));
              }}
              onPlace={(posterId) =>
                savePlacements.mutate(
                  [
                    ...current,
                    {
                      posterId,
                      centerXIn: active.widthIn / 2,
                      // 57" to centre is the standard gallery hanging height.
                      centerYIn: Math.min(57, active.heightIn / 2),
                    },
                  ],
                  { onSuccess: () => logEvent('poster_placed', {}) },
                )
              }
              onRemoveFromWall={(posterId) =>
                writePlacements(current.filter((p) => p.posterId !== posterId))
              }
              onUpload={uploadImage}
              {...(plan === undefined
                ? {}
                : {
                    usageNote: `${countOf(posterList.length, plan.limits.postersPerProject, 'posters')} · ${countOf(plan.usage.images, plan.limits.images, 'uploaded images')} · images up to ${megabytes(plan.limits.uploadBytes)}`,
                  })}
              {...(projectReadOnly
                ? { blockedReason: 'This project is read-only, so no posters can be added.' }
                : postersFull
                  ? { blockedReason: `The ${planName} plan allows ${plan.limits.postersPerProject} posters per project. Delete one to add another.` }
                  : {})}
              onUpdate={async (posterId, poster) => {
                const before = posterList.find((p) => p.id === posterId);
                await updatePoster.mutateAsync({ posterId, poster });
                if (poster.imageKey !== undefined && poster.imageKey !== before?.imageKey) {
                  logEvent('poster_image_set', {});
                }
              }}
              onLocate={(posterId, location) => {
                setSelected(location.wallId);
                setHighlight({ posterId, key: Date.now() });
                stageRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
              }}
            />
          </div>
        )}
      </aside>

      <section className="workspace__main">
        {active === undefined ? (
          <div className="empty">Add a wall and it will be drawn here to scale.</div>
        ) : (
          <>
            <div className="stagebar">
              <strong>{active.name}</strong>
              <span className="muted">
                {formatLength(active.widthIn, lengthMode)} × {formatLength(active.heightIn, lengthMode)}
              </span>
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

              <label htmlFor="wall-bg" className="muted">Wall colour</label>
              <input
                id="wall-bg"
                type="color"
                style={{ width: 44 }}
                value={active.backgroundColor}
                onChange={(e) => replaceWall({ backgroundColor: e.target.value })}
              />

              <button
                type="button"
                className="btn--small btn--tab"
                aria-pressed={snapOn}
                onClick={() => setSnapOn(!snapOn)}
              >
                Snap
              </button>

              <span className="stagebar__spacer" />

              <button
                type="button"
                className="btn--small btn--tab"
                aria-pressed={data?.project.visibility === 'public'}
                title="Public projects appear in Browse walls for everyone"
                onClick={() => {
                  const project = data?.project;
                  if (project === undefined) return;
                  const visibility = project.visibility === 'public' ? 'private' : 'public';
                  updateProject.mutate(
                    { name: project.name, visibility, version: project.version },
                    { onSuccess: () => logEvent('project_visibility_changed', { visibility }) },
                  );
                }}
              >
                {data?.project.visibility === 'public' ? 'Public' : 'Private'}
              </button>

              <button
                type="button"
                className="btn--small btn--tab"
                aria-pressed={showSetup}
                onClick={() => setShowSetup(!showSetup)}
              >
                {showSetup ? 'Hide obstructions' : 'Obstructions'}
              </button>
            </div>

            <div className="stage" ref={stageRef}>
              <WallCanvas
                wall={active}
                posters={posterList}
                placements={current}
                viewport={VIEWPORT}
                lengthMode={lengthMode}
                snapOptions={snapOptions}
                duplicatePosterIds={duplicatePosterIds}
                highlight={highlight}
                onHighlightEnd={() => setHighlight(null)}
                onMove={(posterId, centerXIn, centerYIn) =>
                  writePlacements(
                    current.map((p) =>
                      p.posterId === posterId ? { posterId, centerXIn, centerYIn } : p,
                    ),
                  )
                }
              />
            </div>

            {showSetup && (
              <div>
                <ObstructionForm
                  wall={active}
                  onSubmit={(obstruction) =>
                    replaceWall({ obstructions: [...active.obstructions, obstruction] }, () =>
                      logEvent('obstruction_added', { obstruction_kind: obstruction.kind }),
                    )
                  }
                />
                {active.obstructions.length > 0 && (
                  <ul className="list">
                    {active.obstructions.map((o) => (
                      <ObstructionRow
                        key={o.id}
                        obstruction={o}
                        wall={active}
                        lengthMode={lengthMode}
                        onChange={(next) =>
                          replaceWall({
                            obstructions: active.obstructions.map((x) =>
                              x.id === next.id ? next : x,
                            ),
                          })
                        }
                        onRemove={() =>
                          replaceWall({
                            obstructions: active.obstructions.filter((x) => x.id !== o.id),
                          })
                        }
                      />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
