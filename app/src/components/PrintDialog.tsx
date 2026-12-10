import { useEffect, useRef, useState } from 'react';
import type { PrintDialogProps } from './PrintDialogProps.js';

export function PrintDialog({ onPrint, onClose }: PrintDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [color, setColor] = useState(false);
  const [dimensions, setDimensions] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onPrint({ color, dimensions });
      dialogRef.current?.close();
    } catch (err) {
      setError(`Could not generate the PDF. ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialogRef} className="dialog" aria-labelledby="print-title" onClose={onClose}>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <h3 id="print-title">Print</h3>

        <div className="printchoices">
          <label>
            <input type="checkbox" checked={color} onChange={(e) => setColor(e.target.checked)} />
            Color: show the posters' pictures
          </label>
          <label>
            <input type="checkbox" checked={dimensions} onChange={(e) => setDimensions(e.target.checked)} />
            Dimensions: each poster's height from the floor and gaps on every side
          </label>
        </div>
        <p className="muted">
          {!color && !dimensions
            ? 'Choose at least one.'
            : !dimensions
              ? 'Each wall prints on its own page, as large as the page allows.'
              : color
                ? 'Each wall is drawn with its pictures, with the measurements below.'
                : 'Posters are numbered to match the measurements, for a black-and-white printer.'}
        </p>

        {error !== null && (
          <p className="notice notice--alert" role="alert">{error}</p>
        )}

        <div className="dialog__actions">
          <span className="stagebar__spacer" />
          <button type="button" disabled={busy} onClick={() => dialogRef.current?.close()}>
            Cancel
          </button>
          <button type="submit" className="btn--primary" disabled={busy || (!color && !dimensions)}>
            {busy ? 'Preparing PDF…' : 'Print'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
