import { isLimitError } from '../api/client.js';
import { useDeleteProject } from '../api/queries.js';
import { useLocalProjectPreviews } from '../local/localQueries.js';
import { isNativeApp } from '../platform.js';
import { useMoveDeviceProjects } from '../transfer/transferQueries.js';
import { ProjectCard } from './ProjectCard.js';
import { UpgradeHint } from './UpgradeHint.js';

const where = isNativeApp ? 'on this phone' : 'in this browser';
const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');

/** Projects made before signing in, offered to the account they now can join. */
export function DeviceProjects() {
  const previews = useLocalProjectPreviews();
  const move = useMoveDeviceProjects();
  const remove = useDeleteProject();
  const projects = previews.data ?? [];
  const outcome = move.data;

  if (projects.length === 0 && outcome === undefined) return null;

  return (
    <section className="card" aria-labelledby="device-projects-title">
      <h3 id="device-projects-title">Saved on this device</h3>
      {projects.length > 0 && (
        <>
          <p>
            {projects.length === 1 ? 'One project' : `${projects.length} projects`} you made without signing in{' '}
            {projects.length === 1 ? 'is' : 'are'} saved only {where}. Move {projects.length === 1 ? 'it' : 'them'} into your
            account to keep {projects.length === 1 ? 'it' : 'them'} safe and open {projects.length === 1 ? 'it' : 'them'} anywhere.
          </p>
          <p>
            <button type="button" className="btn--primary" disabled={move.isPending} onClick={() => move.mutate()}>
              {move.isPending ? 'Moving…' : 'Move to my account'}
            </button>
          </p>
        </>
      )}
      {outcome !== undefined && outcome.moved > 0 && (
        <p className="notice" role="status">
          Moved {outcome.moved === 1 ? 'one project' : `${outcome.moved} projects`} into your account.
        </p>
      )}
      {outcome?.stopped !== undefined && (
        <p className="notice notice--alert" role="alert">
          Could not move {outcome.stopped.projectName}, so it stays on this device. {errorText(outcome.stopped.error)}
          {isLimitError(outcome.stopped.error) && <UpgradeHint />}
        </p>
      )}
      {projects.length > 0 && (
        <div className="cardgrid">
          {projects.map((p) => (
            <ProjectCard key={p.id} preview={p} onDelete={(id) => remove.mutate(id)} />
          ))}
        </div>
      )}
    </section>
  );
}
