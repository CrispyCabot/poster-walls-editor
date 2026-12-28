import type { ProjectView } from '../api/ProjectView.js';
import { useExportProject } from '../transfer/transferQueries.js';

/** Saves the project, its pictures included, as a file that Import brings back. */
export function ExportProject({ view }: { view: ProjectView }) {
  const exportProject = useExportProject();

  return (
    <>
      <button
        type="button"
        className="btn--small"
        disabled={exportProject.isPending}
        title="Save this project as a file you can import again, signed in or not"
        onClick={() => exportProject.mutate(view)}
      >
        {exportProject.isPending ? 'Exporting…' : 'Export'}
      </button>
      {exportProject.isSuccess && exportProject.data !== null && (
        <span className="muted" role="status">
          Saved to Downloads as {exportProject.data}
        </span>
      )}
      {exportProject.error !== null && (
        <span className="notice notice--alert" role="alert">
          Could not export. {exportProject.error.message}
        </span>
      )}
    </>
  );
}
