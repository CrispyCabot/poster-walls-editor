import { type LengthMode, type SnapOptions, findDuplicatePlacements, formatLength } from '@pwe/layout-engine';
import type { PrintChoices } from '@pwe/print';
import {
  CreatePosterSchema,
  CreateWallSchema,
  type Obstruction,
  type Placement,
} from '@pwe/shared';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { logEvent, useScreenView } from '../analytics.js';
import { type ProjectView, queryKeys, useProject, useProjectAccess, useProjectView, useUploadImage } from '../api/queries.js';
import { isLimitError } from '../api/client.js';
import { fetchWallPicture } from '../api/fetchWallPicture.js';
import { PLAN_NAMES, countOf, megabytes } from '../api/planLabels.js';
import { useAuth } from '../auth/AuthProvider.js';
import { DiscardChangesDialog } from '../components/DiscardChangesDialog.js';
import { EditBar } from '../components/EditBar.js';
import { EditableName } from '../components/EditableName.js';
import { ObstructionForm } from '../components/ObstructionForm.js';
import { ObstructionRow } from '../components/ObstructionRow.js';
import { PosterPanel } from '../components/PosterPanel.js';
import { findPosterLocations } from '../components/posterLocations.js';
import { WallCanvas } from '../components/WallCanvas.js';
import { UpgradeHint } from '../components/UpgradeHint.js';
import { WallSettings } from '../components/WallSettings.js';
import { draftImageKeys, isDirty, newDraftId, saveDraft } from '../editing/draft.js';
import { copyProject, draftApi, releaseUnusedImages } from '../editing/serverDraftApi.js';
import type { ProjectDraft } from '../editing/ProjectDraft.js';
import { useDraftHistory } from '../editing/useDraftHistory.js';
import { useUndoShortcut } from '../editing/useUndoShortcut.js';
import { useUnsavedChangesGuard } from '../editing/useUnsavedChangesGuard.js';
import { ProjectViewer } from './ProjectViewer.js';

/** Large fixed drawing surface; CSS scales it down to fit the stage. */
const VIEWPORT = { width: 1400, height: 900, padding: 40 };

export function Project() {
  const { id = '' } = useParams();
  const view = useProjectView(id);

  // One read decides everything: owners get their project, read-only until they
  // press Edit; everyone else gets the viewer; a project that is neither theirs
  // nor public 404s.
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

  return <OwnedProject key={id} id={id} view={view.data} />;
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');

function OwnedProject({ id, view }: { id: string; view: ProjectView }) {
  const project = useProject(id);
  const viewQuery = useProjectView(id);
  const access = useProjectAccess(id);
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const history = useDraftHistory();
  const [base, setBase] = useState<ProjectDraft | null>(null);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState<'save' | 'copy' | null>(null);
  const [editError, setEditError] = useState<ReactNode>(null);

  const draft = history.draft;
  const editing = base !== null && draft !== null;
  const dirty = editing && isDirty(base, draft);
  useUndoShortcut(editing && busy === null, history.undo);
  const leaving = useUnsavedChangesGuard(dirty);
  const isFree = access.data?.plan === 'free';

  const failure = (text: string, err: unknown) => (
    <>
      {text} {errorText(err)}
      {isFree && isLimitError(err) && <UpgradeHint />}
    </>
  );

  /** Uploads made during an edit are stored at once; this frees the ones the saved project doesn't use. */
  async function releaseUnsavedUploads(token: string) {
    await releaseUnusedImages(id, token, []);
    void qc.invalidateQueries({ queryKey: queryKeys.account });
    void qc.invalidateQueries({ queryKey: queryKeys.projectAccess(id) });
  }

  async function startEditing() {
    if (accessToken === null) return;
    setStarting(true);
    setEditError(null);
    try {
      // Edits start from the latest saved state, which the assistant connector may have changed.
      const [fresh, meta] = await Promise.all([viewQuery.refetch(), project.refetch()]);
      if (fresh.data === undefined || meta.data === undefined) throw fresh.error ?? meta.error;
      const snapshot: ProjectDraft = {
        name: fresh.data.project.name,
        visibility: fresh.data.project.visibility,
        version: meta.data.project.version,
        walls: fresh.data.walls,
        posters: fresh.data.posters,
        placementsByWall: fresh.data.placementsByWall,
      };
      setBase(snapshot);
      history.start(snapshot);
      // Frees uploads left by an edit that was closed without saving.
      void releaseUnsavedUploads(accessToken);
      logEvent('project_edit_started', {});
    } catch (err) {
      setEditError(failure('Could not start editing.', err));
    } finally {
      setStarting(false);
    }
  }

  async function refresh() {
    await qc.invalidateQueries({ queryKey: ['projects'] });
    void qc.invalidateQueries({ queryKey: queryKeys.account });
    void qc.invalidateQueries({ queryKey: ['public', 'projects'] });
  }

  function stopEditing() {
    setBase(null);
    history.stop();
    setEditError(null);
  }

  async function save() {
    if (!editing || accessToken === null) return;
    setBusy('save');
    setEditError(null);
    const result = await saveDraft(base, draft, draftApi(id, accessToken));
    if (result.error !== undefined) {
      if (result.saved !== base) {
        setBase(result.saved);
        history.start(result.draft);
      }
      void refresh();
      setEditError(failure('Some changes were not saved.', result.error));
      setBusy(null);
      return;
    }
    if (draft.visibility !== base.visibility) logEvent('project_visibility_changed', { visibility: draft.visibility });
    logEvent('project_edit_finished', { outcome: 'saved' });
    await refresh();
    stopEditing();
    setBusy(null);
    void releaseUnsavedUploads(accessToken);
  }

  function cancel() {
    if (accessToken === null) return;
    logEvent('project_edit_finished', { outcome: 'cancelled' });
    stopEditing();
    void releaseUnsavedUploads(accessToken);
  }

  function leaveWithoutSaving(proceed: () => void) {
    if (accessToken === null) return;
    logEvent('project_edit_finished', { outcome: 'left' });
    void releaseUnsavedUploads(accessToken);
    proceed();
  }

  async function saveAsNew(name: string) {
    if (!editing || accessToken === null) return;
    setBusy('copy');
    setEditError(null);
    try {
      const created = await copyProject(id, accessToken, draft, name);
      logEvent('project_edit_finished', { outcome: 'new_project' });
      stopEditing();
      void releaseUnsavedUploads(accessToken);
      await refresh();
      void navigate(`/projects/${created.id}`);
    } catch (err) {
      setEditError(failure('Could not create the new project.', err));
    } finally {
      setBusy(null);
    }
  }

  async function handlePrint({ color, dimensions, rounding }: PrintChoices, lengthMode: LengthMode) {
    if (color && accessToken === null) throw new Error('Sign in again to print in color.');
    const wallPictures: Record<string, Uint8Array> = {};
    if (color) {
      const pictures = await Promise.all(view.walls.map((w) => fetchWallPicture(id, w.id, accessToken!)));
      view.walls.forEach((w, i) => {
        wallPictures[w.id] = pictures[i]!;
      });
    }
    // Loaded on demand: pdf-lib is a sizeable dependency that most visits to
    // this page never need.
    const [{ buildDimensionsPdf, printoutFileName }, { downloadPdf }] = await Promise.all([
      import('@pwe/print'),
      import('../print/downloadPdf.js'),
    ]);
    const bytes = await buildDimensionsPdf(view.walls, view.posters, view.placementsByWall, lengthMode, {
      wallPictures,
      dimensions,
      rounding,
    });
    await downloadPdf(bytes, printoutFileName(view.project.name, { color, dimensions }));
    logEvent('dimensions_printed', {
      length_mode: lengthMode,
      color: color ? 'yes' : 'no',
      dimensions: dimensions ? 'yes' : 'no',
    });
  }

  if (!editing) {
    const plan = access.data;
    return (
      <>
        {editError !== null && (
          <p className="notice notice--alert" role="alert">{editError}</p>
        )}
        <ProjectViewer
          view={view}
          owner={{
            onEdit: () => void startEditing(),
            isStartingEdit: starting,
            onPrint: handlePrint,
            ...(plan?.readOnly === true
              ? {
                  editBlockedReason: (
                    <>
                      This project is read-only because your account has more projects than the {PLAN_NAMES[plan.plan]} plan
                      allows. It can still be viewed, printed and deleted.
                      {isFree && <UpgradeHint />}
                    </>
                  ),
                }
              : {}),
          }}
        />
      </>
    );
  }

  return (
    <>
      {leaving.state === 'blocked' && (
        <DiscardChangesDialog
          onDiscard={() => leaveWithoutSaving(leaving.proceed)}
          onKeepEditing={leaving.reset}
        />
      )}
      <ProjectEditor
        id={id}
        draft={draft}
        change={history.change}
        editBar={
          <EditBar
            dirty={dirty}
            busy={busy}
            canUndo={history.canUndo}
            error={editError}
            defaultCopyName={`${draft.name} (copy)`}
            onUndo={history.undo}
            onSave={() => void save()}
            onCancel={cancel}
            onSaveAsNew={(name) => void saveAsNew(name)}
          />
        }
      />
    </>
  );
}

function ProjectEditor({
  id,
  draft,
  change,
  editBar,
}: {
  id: string;
  draft: ProjectDraft;
  change: (edit: (draft: ProjectDraft) => ProjectDraft, mergeKey?: string) => void;
  editBar: ReactNode;
}) {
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

  const walls = draft.walls;
  const active = walls.find((w) => w.id === selected) ?? walls[0];

  const duplicateWalls = useMemo(
    () => findDuplicatePlacements(walls, draft.placementsByWall),
    [walls, draft.placementsByWall],
  );
  const duplicatePosterIds = useMemo(
    () => new Set(duplicateWalls.keys()),
    [duplicateWalls],
  );

  const uploadImage = useUploadImage(id);
  const access = useProjectAccess(id);

  const [wallName, setWallName] = useState('');
  const [wallWidth, setWallWidth] = useState('144');
  const [wallHeight, setWallHeight] = useState('96');

  const posterList = draft.posters;
  const current = active === undefined ? [] : (draft.placementsByWall[active.id] ?? []);
  const placedIds = new Set(current.map((p) => p.posterId));
  const locations = findPosterLocations(walls, draft.placementsByWall);

  const selectWall = (wallId: string) => {
    setSelected(wallId);
    setHighlight(null);
  };

  const writePlacements = (next: Placement[]) => {
    if (active === undefined) return;
    change((d) => ({ ...d, placementsByWall: { ...d.placementsByWall, [active.id]: next } }));
  };

  const plan = access.data;
  const planName = plan === undefined ? '' : PLAN_NAMES[plan.plan];
  const upgradeHint = plan?.plan === 'free' ? <UpgradeHint /> : null;
  const projectReadOnly = plan?.readOnly === true;
  const readOnlyWalls = new Set(plan?.readOnlyWallIds ?? []);
  const wallsFull = plan !== undefined && walls.length >= plan.limits.wallsPerProject;
  const postersFull = plan !== undefined && posterList.length >= plan.limits.postersPerProject;

  const replaceWall = (
    patch: Partial<{
      name: string;
      widthIn: number;
      heightIn: number;
      backgroundColor: string;
      obstructions: Obstruction[];
    }>,
    mergeKey?: string,
  ) => {
    if (active === undefined) return;
    change((d) => ({ ...d, walls: d.walls.map((w) => (w.id === active.id ? { ...w, ...patch } : w)) }), mergeKey);
  };

  const removeWall = (wallId: string) =>
    change((d) => {
      const { [wallId]: _gone, ...placementsByWall } = d.placementsByWall;
      return { ...d, walls: d.walls.filter((w) => w.id !== wallId), placementsByWall };
    });

  const removePoster = (posterId: string) =>
    change((d) => ({
      ...d,
      posters: d.posters.filter((p) => p.id !== posterId),
      placementsByWall: Object.fromEntries(
        Object.entries(d.placementsByWall).map(([wallId, placements]) => [
          wallId,
          placements.filter((p) => p.posterId !== posterId),
        ]),
      ),
    }));

  return (
    <div className="workspace">
      <aside className="workspace__side">
        {editBar}
        <EditableName
          ariaLabel="Project name"
          value={draft.name}
          isSaving={false}
          error={null}
          onSave={(name) => change((d) => ({ ...d, name }))}
        />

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
                  onClick={() => removeWall(w.id)}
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
            {upgradeHint}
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
              const wall = { id: newDraftId(), ...CreateWallSchema.parse({ name: wallName.trim(), widthIn: w, heightIn: h }) };
              change((d) => ({
                ...d,
                walls: [...d.walls, wall],
                placementsByWall: { ...d.placementsByWall, [wall.id]: [] },
              }));
              logEvent('wall_added', {});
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
              <button type="submit" className="btn--primary btn--small">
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
            isSaving={false}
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
              isAdding={false}
              onAdd={(poster) => {
                const added = { id: newDraftId(), ...CreatePosterSchema.parse(poster) };
                change((d) => ({ ...d, posters: [...d.posters, added] }));
                logEvent('poster_added', {
                  poster_shape: added.shape,
                  has_image: added.imageKey === undefined ? 'no' : 'yes',
                });
              }}
              onDelete={removePoster}
              onPlace={(posterId) => {
                writePlacements([
                  ...current,
                  {
                    posterId,
                    centerXIn: active.widthIn / 2,
                    // 57" to centre is the standard gallery hanging height.
                    centerYIn: Math.min(57, active.heightIn / 2),
                  },
                ]);
                logEvent('poster_placed', {});
              }}
              onRemoveFromWall={(posterId) =>
                writePlacements(current.filter((p) => p.posterId !== posterId))
              }
              onUpload={(file) => uploadImage(file, draftImageKeys(draft))}
              upgradeHint={upgradeHint}
              {...(plan === undefined
                ? {}
                : {
                    usageNote: (
                      <>
                        {countOf(posterList.length, plan.limits.postersPerProject, 'posters')} ·{' '}
                        {countOf(plan.usage.images, plan.limits.images, 'uploaded images')} · images up to{' '}
                        {megabytes(plan.limits.uploadBytes)}
                        {plan.usage.images >= plan.limits.images && upgradeHint}
                      </>
                    ),
                  })}
              {...(projectReadOnly
                ? { blockedReason: 'This project is read-only, so no posters can be added.' }
                : postersFull
                  ? {
                      blockedReason: (
                        <>
                          The {planName} plan allows {plan.limits.postersPerProject} posters per project. Delete one to
                          add another.
                          {upgradeHint}
                        </>
                      ),
                    }
                  : {})}
              onUpdate={async (posterId, poster) => {
                const before = posterList.find((p) => p.id === posterId);
                change((d) => ({
                  ...d,
                  posters: d.posters.map((p) => (p.id === posterId ? { id: posterId, ...CreatePosterSchema.parse(poster) } : p)),
                }));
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
                onChange={(e) => replaceWall({ backgroundColor: e.target.value }, `wall-colour-${active.id}`)}
              />

              <button
                type="button"
                className="btn--small btn--tab"
                aria-pressed={snapOn}
                title="Line posters up with each other, obstructions and the wall edges"
                onClick={() => setSnapOn(!snapOn)}
              >
                Snap
              </button>

              <span className="stagebar__spacer" />

              <button
                type="button"
                className="btn--small btn--tab"
                aria-pressed={draft.visibility === 'public'}
                title="Public projects appear in Browse walls for everyone"
                onClick={() => {
                  const visibility = draft.visibility === 'public' ? 'private' : 'public';
                  change((d) => ({ ...d, visibility }));
                }}
              >
                {draft.visibility === 'public' ? 'Public' : 'Private'}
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

            <p className="stage-hint muted" data-testid="snap-hint">
              <span className="stage-hint__pointer">
                Hold <kbd>Alt</kbd> (<kbd>Option</kbd> on Mac) while dragging to place a poster freely, without snapping.
              </span>
              <span className="stage-hint__touch">
                Turn off Snap to place posters freely.
              </span>
            </p>

            {showSetup && (
              <div>
                <ObstructionForm
                  wall={active}
                  onSubmit={(obstruction) => {
                    replaceWall({ obstructions: [...active.obstructions, obstruction] });
                    logEvent('obstruction_added', { obstruction_kind: obstruction.kind });
                  }}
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
