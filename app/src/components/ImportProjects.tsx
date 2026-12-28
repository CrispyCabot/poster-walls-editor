import { useAuth } from '../auth/AuthProvider.js';
import { useImportProjectFiles } from '../transfer/transferQueries.js';
import { UpgradeHint } from './UpgradeHint.js';

/** Brings back projects saved with Export: into the account when signed in, onto this device when not. */
export function ImportProjects() {
  const { status } = useAuth();
  const importFiles = useImportProjectFiles();
  const outcome = importFiles.data;

  return (
    <section className="card" aria-labelledby="import-projects-title">
      <h3 id="import-projects-title">Import projects</h3>
      <p className="muted">
        Bring back walls you exported earlier, with their posters and pictures.{' '}
        {status === 'signed-in' ? 'Each file becomes a new project in your account.' : 'Each file becomes a new project saved on this device.'}
      </p>
      <span className="filefield">
        <input
          id="import-projects"
          className="filefield__input"
          type="file"
          accept=".json,application/json"
          multiple
          disabled={importFiles.isPending}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            if (files.length > 0) importFiles.mutate(files);
          }}
        />
        <label className="filebtn" htmlFor="import-projects">
          {importFiles.isPending ? 'Importing…' : 'Choose files'}
        </label>
      </span>
      {outcome !== undefined && outcome.imported.length > 0 && (
        <p className="notice" role="status">
          Imported {outcome.imported.join(', ')}.
        </p>
      )}
      {outcome?.failed.map((f) => (
        <p key={f.fileName} className="notice notice--alert" role="alert">
          Could not import {f.fileName}. {f.message}
          {status === 'signed-in' && f.overLimit && <UpgradeHint />}
        </p>
      ))}
    </section>
  );
}
