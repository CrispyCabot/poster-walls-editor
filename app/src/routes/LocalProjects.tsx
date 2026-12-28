import { useScreenView } from '../analytics.js';
import { countOf } from '../api/planLabels.js';
import { useDeleteProject } from '../api/queries.js';
import { ImportProjects } from '../components/ImportProjects.js';
import { KeepYourWork } from '../components/KeepYourWork.js';
import { ProjectCard } from '../components/ProjectCard.js';
import { StartProject } from '../components/StartProject.js';
import { LOCAL_LIMITS } from '../local/localProjects.js';
import { useCreateLocalProject, useLocalProjectPreviews, useLocalUsage } from '../local/localQueries.js';

/** The projects page for people who haven't signed in: everything lives on this device, within the Free plan's limits. */
export function LocalProjects() {
  const previews = useLocalProjectPreviews();
  const usage = useLocalUsage();
  const create = useCreateLocalProject();
  const remove = useDeleteProject();
  useScreenView('device_projects');

  if (previews.isLoading) return <p className="notice">Loading your projects…</p>;
  if (previews.error !== null) {
    return (
      <p className="notice notice--alert" role="alert">
        Could not read the projects saved on this device. {previews.error.message}
      </p>
    );
  }

  const projects = previews.data ?? [];
  const atLimit = projects.length >= LOCAL_LIMITS.projects;

  return (
    <div className="page">
      <div className="pagehead">
        <h1>Your projects</h1>
        {usage.data !== undefined && (
          <span className="muted">
            Free plan · {countOf(usage.data.projects, LOCAL_LIMITS.projects, 'projects')} ·{' '}
            {countOf(usage.data.images, LOCAL_LIMITS.images, 'images')}
          </span>
        )}
      </div>

      <KeepYourWork scope="list" />

      <StartProject
        onCreate={(name) => create.mutate(name)}
        isPending={create.isPending}
        limitNote={atLimit ? `The Free plan allows ${LOCAL_LIMITS.projects} projects. Delete one to start another.` : null}
      />

      {create.error !== null && (
        <p className="notice notice--alert" role="alert">
          Could not create that project. {create.error.message}
        </p>
      )}

      {projects.length === 0 ? (
        <div className="empty">No projects yet. Name a room above to start measuring its walls. No account needed.</div>
      ) : (
        <div className="cardgrid">
          {projects.map((p) => (
            <ProjectCard key={p.id} preview={p} onDelete={(id) => remove.mutate(id)} />
          ))}
        </div>
      )}

      <ImportProjects />
    </div>
  );
}
