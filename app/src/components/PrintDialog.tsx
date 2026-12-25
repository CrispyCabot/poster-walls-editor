import type { InchRounding } from '@pwe/layout-engine';
import { useEffect, useRef, useState } from 'react';
import { Downloads } from '../download/downloads.js';
import type { SavedFile } from '../download/SavedFile.js';
import { saveBlob } from '../download/saveBlob.js';
import { saveToDownloads } from '../download/saveToDownloads.js';
import { shareBlob } from '../download/shareBlob.js';
import { isNativeApp } from '../platform.js';
import type { PdfFile } from '../print/PdfFile.js';
import type { PrintDialogProps } from './PrintDialogProps.js';
import { Toggle } from './Toggle.js';

const ROUNDING_CHOICES: { value: InchRounding; label: string }[] = [
  { value: 16, label: '1/16 inch' },
  { value: 8, label: '1/8 inch' },
  { value: 4, label: '1/4 inch' },
  { value: 2, label: '1/2 inch' },
  { value: 1, label: 'inch' },
];

export function PrintDialog({ onPrint, onClose }: PrintDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [color, setColor] = useState(false);
  const [dimensions, setDimensions] = useState(true);
  const [rounding, setRounding] = useState<InchRounding>(16);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedFile | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  async function makePdf(deliver: (file: PdfFile) => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await deliver(await onPrint({ color, dimensions, rounding }));
    } catch (err) {
      setError(`Could not generate the PDF. ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void makePdf(async ({ blob, filename }) => {
      if (!isNativeApp) {
        await saveBlob(blob, filename);
        dialogRef.current?.close();
        return;
      }
      setSaved(await saveToDownloads(blob, filename));
    });
  }

  function share() {
    void makePdf(async ({ blob, filename }) => {
      await shareBlob(blob, filename);
      dialogRef.current?.close();
    });
  }

  async function openSaved(file: SavedFile) {
    setError(null);
    try {
      await Downloads.open({ uri: file.uri, mimeType: 'application/pdf' });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <dialog ref={dialogRef} className="dialog" aria-labelledby="print-title" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <h3 id="print-title">Print</h3>

        <div className="printoptions">
          <div className="printoption">
            <div className="printoption__text">
              <label htmlFor="print-color">Color</label>
              <span id="print-color-hint" className="muted">
                Show the posters' pictures
              </span>
            </div>
            <Toggle id="print-color" checked={color} onChange={setColor} describedBy="print-color-hint" />
          </div>
          <div className="printoption">
            <div className="printoption__text">
              <label htmlFor="print-dimensions">Dimensions</label>
              <span id="print-dimensions-hint" className="muted">
                Height from the floor and the gap on every side
              </span>
            </div>
            <Toggle
              id="print-dimensions"
              checked={dimensions}
              onChange={setDimensions}
              describedBy="print-dimensions-hint"
            />
          </div>
          <div className="printoption">
            <div className="printoption__text">
              <label htmlFor="print-rounding">Round to the nearest</label>
              <span className="muted">{dimensions ? 'Lengths print as fractions' : 'Only used with dimensions'}</span>
            </div>
            <select
              id="print-rounding"
              value={rounding}
              disabled={!dimensions}
              onChange={(e) => setRounding(Number(e.target.value) as InchRounding)}
            >
              {ROUNDING_CHOICES.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="muted printoptions__summary">
          {!color && !dimensions
            ? 'Choose at least one.'
            : !dimensions
              ? 'Each wall prints on its own page, as large as the page allows.'
              : color
                ? 'Each wall is drawn with its pictures, with the measurements below.'
                : 'Posters are numbered to match the measurements, for a black-and-white printer.'}
        </p>

        {saved !== null && (
          <p className="notice" role="status">
            Saved {saved.name}
            {saved.inDownloads && ' to Downloads'}.
          </p>
        )}

        {error !== null && (
          <p className="notice notice--alert" role="alert">{error}</p>
        )}

        <div className="dialog__actions">
          <span className="stagebar__spacer" />
          {saved !== null ? (
            <>
              <button type="button" onClick={() => dialogRef.current?.close()}>
                Done
              </button>
              <button type="button" className="btn--primary" onClick={() => void openSaved(saved)}>
                Open PDF
              </button>
            </>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={() => dialogRef.current?.close()}>
                Cancel
              </button>
              {isNativeApp && (
                <button type="button" disabled={busy || (!color && !dimensions)} onClick={share}>
                  Share
                </button>
              )}
              <button type="submit" className="btn--primary" disabled={busy || (!color && !dimensions)}>
                {busy ? 'Preparing PDF…' : isNativeApp ? 'Save to Downloads' : 'Download PDF'}
              </button>
            </>
          )}
        </div>
      </form>
    </dialog>
  );
}
