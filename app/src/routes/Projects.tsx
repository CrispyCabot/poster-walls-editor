import { useEffect } from 'react';
import { useScreenView } from '../analytics.js';
import { isLimitError } from '../api/client.js';
import { PLAN_NAMES, countOf } from '../api/planLabels.js';
import { useAccount, useCreateProject, useDeleteProject, useProjectPreviews } from '../api/queries.js';
import { useAuth } from '../auth/AuthProvider.js';
import { DeviceProjects } from '../components/DeviceProjects.js';
import { ImportProjects } from '../components/ImportProjects.js';
import { ProjectCard } from '../components/ProjectCard.js';
import { StartProject } from '../components/StartProject.js';
import { saveProjectList } from '../offline/offlineStore.js';
import { isNativeApp } from '../platform.js';
import { UpgradeHint } from '../components/UpgradeHint.js';

export function Projects() {
  const { data, isLoading, error } = useProjectPreviews();
  const create = useCreateProject();
  const remove = useDeleteProject();
  const account = useAccount();
  useScreenView('projects');
  const { sub } = useAuth();

  useEffect(() => {
    if (isNativeApp && sub !== null && data !== undefined) void saveProjectList(data.projects, sub);
  }, [data, sub]);

  if (isLoading) return <p className="notice">Loading your projects…</p>;

  if (error) {
    return (
      <p className="notice notice--alert" role="alert">
        Could not load your projects. {(error as Error).message}
      </p>
    );
  }

  const projects = data?.projects ?? [];
  const summary = account.data;
  const atLimit = summary !== undefined && summary.usage.projects >= summary.limits.projects;
  const readOnlyIds = new Set(summary?.readOnlyProjectIds ?? []);
  const upgradeHint = summary?.plan === 'free' ? <UpgradeHint /> : null;

  return (
    <div className="page">
      <DeviceProjects />

      <div className="pagehead">
        <h1>Your projects</h1>
        <span className="muted">
          {summary === undefined
            ? `${projects.length} ${projects.length === 1 ? 'project' : 'projects'}`
            : `${PLAN_NAMES[summary.plan]} plan · ${countOf(summary.usage.projects, summary.limits.projects, 'projects')} · ${countOf(summary.usage.images, summary.limits.images, 'images')}`}
        </span>
      </div>

      {readOnlyIds.size > 0 && (
        <p className="notice" role="status">
          You have more projects than the {PLAN_NAMES[summary!.plan]} plan allows, so {readOnlyIds.size === 1 ? 'one is' : `${readOnlyIds.size} are`} read-only.
          Nothing is deleted: read-only projects can still be opened, printed and deleted.
          {upgradeHint}
        </p>
      )}

      <StartProject
        onCreate={(name) => create.mutate(name)}
        isPending={create.isPending}
        limitNote={
          atLimit ? (
            <>
              The {PLAN_NAMES[summary.plan]} plan allows {summary.limits.projects} projects. Delete one to start another.
              {upgradeHint}
            </>
          ) : null
        }
      />

      {create.error && (
        <p className="notice notice--alert" role="alert">
          Could not create that project. {(create.error as Error).message}
          {isLimitError(create.error) && upgradeHint}
        </p>
      )}

      {projects.length === 0 ? (
        <div className="empty">
          No projects yet. Name a room above to start measuring its walls.
        </div>
      ) : (
        <div className="cardgrid">
          {projects.map((p) => (
            <ProjectCard
              key={p.id}
              preview={p}
              onDelete={(id) => remove.mutate(id)}
              readOnly={readOnlyIds.has(p.id)}
            />
          ))}
        </div>
      )}

      <ImportProjects />
    </div>
  );
}
