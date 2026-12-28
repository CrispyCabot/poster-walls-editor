import { ProjectCard } from '../components/ProjectCard.js';
import { useLocalProjectPreviews } from '../local/localQueries.js';
import { useSavedProjectList } from '../offline/savedQueries.js';

/** The projects saved on the device, listed while the app has no connection. */
export function OfflineProjects() {
  const saved = useSavedProjectList();
  const device = useLocalProjectPreviews();

  if (saved.isLoading || device.isLoading) return <p className="notice">Loading your projects…</p>;

  const projects = saved.data?.projects ?? [];
  const deviceProjects = device.data ?? [];
  return (
    <div className="page">
      <div className="pagehead">
        <h1>Your projects</h1>
      </div>
      <p className="notice" role="status">
        You're offline. Your account's projects show the copies saved on this phone, and editing them needs a connection.
      </p>
      {projects.length > 0 && (
        <div className="cardgrid">
          {projects.map((p) => (
            <ProjectCard key={p.id} preview={p} />
          ))}
        </div>
      )}
      {deviceProjects.length > 0 && (
        <>
          <h2>Saved only on this phone</h2>
          <p className="muted">Projects made without an account open and edit offline too.</p>
          <div className="cardgrid">
            {deviceProjects.map((p) => (
              <ProjectCard key={p.id} preview={p} />
            ))}
          </div>
        </>
      )}
      {projects.length === 0 && deviceProjects.length === 0 && (
        <div className="empty">No projects are saved on this phone yet. Open a project with a connection to keep a copy.</div>
      )}
    </div>
  );
}
