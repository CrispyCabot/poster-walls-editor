import { ProjectCard } from '../components/ProjectCard.js';
import { useSavedProjectList } from '../offline/savedQueries.js';

/** The projects saved on the device, listed while the app has no connection. */
export function OfflineProjects() {
  const saved = useSavedProjectList();

  if (saved.isLoading) return <p className="notice">Loading your projects…</p>;

  const projects = saved.data?.projects ?? [];
  return (
    <div className="page">
      <div className="pagehead">
        <h1>Your projects</h1>
      </div>
      <p className="notice" role="status">
        You're offline. These are the projects saved on this phone; editing needs a connection.
      </p>
      {projects.length === 0 ? (
        <div className="empty">No projects are saved on this phone yet. Open a project with a connection to keep a copy.</div>
      ) : (
        <div className="cardgrid">
          {projects.map((p) => (
            <ProjectCard key={p.id} preview={p} />
          ))}
        </div>
      )}
    </div>
  );
}
