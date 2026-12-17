import { posterImageUrl } from '../images/posterImageUrl.js';
import type { LengthMode } from '@pwe/layout-engine';
import type { CreatePosterInput, Poster } from '@pwe/shared';
import { type ReactNode, useState } from 'react';
import { isLimitError } from '../api/client.js';
import { LocateButton } from './LocateButton.js';
import { PosterEditDialog } from './PosterEditDialog.js';
import { PosterFields } from './PosterFields.js';
import type { PosterLocation } from './PosterLocation.js';
import { EditIcon } from './icons.js';
import { EMPTY_POSTER_FORM, parsePosterForm } from './posterForm.js';

export interface PosterPanelProps {
  posters: Poster[];
  placedIds: Set<string>;
  /** Every placement of each poster, across all walls. */
  locations: Map<string, PosterLocation[]>;
  /** Poster id -> names of every wall it's hung on, present only when that's 2+. */
  duplicateWalls: Map<string, string[]>;
  lengthMode: LengthMode;
  isAdding: boolean;
  onAdd: (poster: CreatePosterInput) => void;
  onDelete: (posterId: string) => void;
  onPlace: (posterId: string) => void;
  onRemoveFromWall: (posterId: string) => void;
  onLocate: (posterId: string, location: PosterLocation) => void;
  /** Uploads the file and resolves to the stored image key. */
  onUpload: (file: File) => Promise<string>;
  /** Replaces an existing poster, keeping its id so placements survive. */
  onUpdate: (posterId: string, poster: CreatePosterInput) => Promise<void>;
  /** Plan usage shown under the heading, such as "12 of 50 posters". */
  usageNote?: ReactNode;
  /** Why no poster can be added right now; the add form is hidden while set. */
  blockedReason?: ReactNode;
  /** Shown after an upload refused for the plan's image limit. */
  upgradeHint: ReactNode;
}

function hangStatus(onThisWall: boolean, onAnyWall: boolean) {
  if (onThisWall) return { className: 'poster-chip--here', label: 'On this wall' };
  if (!onAnyWall) return { className: 'poster-chip--unplaced', label: 'Not on any wall' };
  return { className: '', label: 'On another wall' };
}

export function PosterPanel({
  posters,
  placedIds,
  locations,
  duplicateWalls,
  lengthMode,
  isAdding,
  onAdd,
  onDelete,
  onPlace,
  onRemoveFromWall,
  onLocate,
  onUpload,
  onUpdate,
  usageNote,
  blockedReason,
  upgradeHint,
}: PosterPanelProps) {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  const [values, setValues] = useState(EMPTY_POSTER_FORM);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReactNode>(null);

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
      const imageKey = file === null ? undefined : await onUpload(file);
      onAdd({ ...parsed.poster, ...(imageKey === undefined ? {} : { imageKey }) });
      setValues({ ...values, name: '' });
      setFile(null);
      // The file input holds its own value.
      (e.target as HTMLFormElement).reset();
    } catch (err) {
      setError(
        <>
          Could not upload that image. {(err as Error).message}
          {isLimitError(err) && upgradeHint}
        </>,
      );
    } finally {
      setBusy(false);
    }
  }

  const needle = query.trim().toLowerCase();
  const shown = posters.filter((p) => p.name.toLowerCase().includes(needle));
  const editing = posters.find((p) => p.id === editingId);

  return (
    <>
      <h3>Posters</h3>
      {usageNote !== undefined && <p className="muted">{usageNote}</p>}

      {posters.length === 0 ? (
        <p className="muted">None yet. Add one below and drag it onto the wall.</p>
      ) : (
        <>
          <input
            type="search"
            className="poster-search"
            aria-label="Search posters"
            placeholder="Search posters"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {shown.length === 0 && <p className="muted">No posters match "{query.trim()}".</p>}
          <div>
            {shown.map((p) => {
              const placed = placedIds.has(p.id);
              const spots = locations.get(p.id) ?? [];
              const status = hangStatus(placed, placed || spots.length > 0);
              return (
                <div
                  className={`poster-chip ${status.className}`}
                  key={p.id}
                  title={status.label}
                  data-testid={`poster-chip-${p.id}`}
                >
                  {p.imageKey === undefined ? (
                    <span className="swatch" style={{ background: p.frameColor }} aria-hidden="true" />
                  ) : (
                    <img className="thumb" src={posterImageUrl(p.imageKey)} alt="" />
                  )}
                  <span className="poster-chip__meta">
                    <span className="poster-chip__name">{p.name}</span>
                    <span className="muted">
                      {p.widthIn}" × {p.heightIn}"
                    </span>
                    <span className="visually-hidden">{status.label}</span>
                    {duplicateWalls.has(p.id) && (
                      <span className="poster-chip__warning" role="alert">
                        ⚠ Hung on multiple walls: {duplicateWalls.get(p.id)!.join(', ')}
                      </span>
                    )}
                  </span>
                  <LocateButton
                    posterName={p.name}
                    locations={spots}
                    lengthMode={lengthMode}
                    onLocate={(location) => onLocate(p.id, location)}
                  />
                  <button
                    type="button"
                    className="btn--small btn--icon"
                    aria-label={`Edit ${p.name}`}
                    title="Edit"
                    onClick={() => setEditingId(p.id)}
                  >
                    <EditIcon />
                  </button>
                  <button
                    type="button"
                    className="btn--small"
                    onClick={() => (placed ? onRemoveFromWall(p.id) : onPlace(p.id))}
                  >
                    {placed ? 'Take down' : 'Hang'}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {editing !== undefined && (
        <PosterEditDialog
          key={editing.id}
          poster={editing}
          onUpload={onUpload}
          upgradeHint={upgradeHint}
          onSave={(poster) => onUpdate(editing.id, poster)}
          onDelete={() => onDelete(editing.id)}
          onClose={() => setEditingId(null)}
        />
      )}

      {blockedReason !== undefined ? (
        <p className="notice" style={{ marginTop: 16 }}>{blockedReason}</p>
      ) : (
        <form className="card" onSubmit={(e) => void handleSubmit(e)} style={{ marginTop: 16 }}>
          <h3>Add a poster</h3>
          <div className="fields">
            <PosterFields
              idPrefix="poster"
              values={values}
              onChange={setValues}
              file={file}
              onFileChange={setFile}
              imageLabel="Image (optional)"
              emptyFileLabel="Choose a file"
            />

            <button type="submit" className="btn--primary" disabled={busy || isAdding}>
              {busy ? 'Uploading…' : 'Add poster'}
            </button>
          </div>

          {error !== null && (
            <p className="notice notice--alert" role="alert">{error}</p>
          )}
        </form>
      )}
    </>
  );
}
