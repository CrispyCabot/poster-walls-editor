import { useSavedProjectView } from '../offline/savedQueries.js';
import { printProject } from '../print/printProject.js';
import { ProjectViewer } from './ProjectViewer.js';

const savedOn = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** The copy of an owned project kept on the device, shown while the app has no connection. */
export function OfflineProject({ id }: { id: string }) {
  const saved = useSavedProjectView(id);

  if (saved.isLoading) return <p className="notice">Loading project…</p>;
  if (saved.data == null) {
    return (
      <p className="notice" role="status">
        You're offline, and this project isn't saved on this phone. Open it once with a connection to keep a copy.
      </p>
    );
  }

  const { view, savedAt } = saved.data;
  return (
    <ProjectViewer
      view={view}
      owner={{
        onEdit: () => undefined,
        isStartingEdit: false,
        editBlockedReason: <>You're offline, so this is the copy saved {savedOn(savedAt)}. Editing needs a connection.</>,
        onPrint: async (choices, lengthMode) => {
          if (choices.color) throw new Error('Color printing needs a connection.');
          return printProject(view, choices, lengthMode, null);
        },
      }}
    />
  );
}
