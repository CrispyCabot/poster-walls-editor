import { useState } from 'react';
import type { EditBarProps } from './EditBarProps.js';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export function EditBar({
  dirty,
  busy,
  canUndo,
  error,
  defaultCopyName,
  onUndo,
  onSave,
  onCancel,
  onSaveAsNew,
}: EditBarProps) {
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [copyName, setCopyName] = useState<string | null>(null);
  const working = busy !== null;

  return (
    <div className="editbar" role="region" aria-label="Editing">
      <div className="editbar__row">
        <strong>Editing</strong>
        <span className="muted">{dirty ? 'Unsaved changes' : 'No changes yet'}</span>
      </div>
      <div className="editbar__row">
        <button type="button" className="btn--primary btn--small" disabled={!dirty || working} onClick={onSave}>
          {busy === 'save' ? 'Saving…' : 'Save changes'}
        </button>
        <button
          type="button"
          className="btn--small"
          disabled={working}
          onClick={() => (dirty ? setConfirmingCancel(true) : onCancel())}
        >
          Cancel
        </button>
        <button
          type="button"
          className="btn--small"
          disabled={working}
          title="Save these edits as a new project and leave this one as it was"
          onClick={() => setCopyName(defaultCopyName)}
        >
          Move to new project
        </button>
        <button
          type="button"
          className="btn--small"
          disabled={!canUndo || working}
          title={`Undo (${isMac ? 'Cmd' : 'Ctrl'}+Z)`}
          onClick={onUndo}
        >
          Undo
        </button>
      </div>

      {confirmingCancel && (
        <div className="editbar__row" role="alert">
          <span>Discard your unsaved changes?</span>
          <button
            type="button"
            className="btn--danger"
            onClick={() => {
              setConfirmingCancel(false);
              onCancel();
            }}
          >
            Discard
          </button>
          <button type="button" className="btn--small" onClick={() => setConfirmingCancel(false)}>
            Keep editing
          </button>
        </div>
      )}

      {copyName !== null && (
        <form
          className="editbar__row"
          onSubmit={(e) => {
            e.preventDefault();
            const name = copyName.trim();
            if (name !== '') onSaveAsNew(name);
          }}
        >
          <label htmlFor="new-project-name" className="muted">
            New project name. This project stays as it was.
          </label>
          <input
            id="new-project-name"
            value={copyName}
            maxLength={200}
            onChange={(e) => setCopyName(e.target.value)}
          />
          <button type="submit" className="btn--primary btn--small" disabled={working || copyName.trim() === ''}>
            {busy === 'copy' ? 'Creating…' : 'Create project'}
          </button>
          <button type="button" className="btn--small" disabled={working} onClick={() => setCopyName(null)}>
            Back
          </button>
        </form>
      )}

      {error !== null && (
        <p className="notice notice--alert" role="alert">{error}</p>
      )}
    </div>
  );
}
