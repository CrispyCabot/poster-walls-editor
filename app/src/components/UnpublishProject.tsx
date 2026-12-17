import { useState } from 'react';
import { useUnpublishProject } from '../api/queries.js';
import { UnpublishDialog } from './UnpublishDialog.js';
import type { UnpublishProjectProps } from './UnpublishProjectProps.js';

/** Admin-only: the API checks the `admin` group, and the view's `canUnpublish` decides whether this shows. */
export function UnpublishProject({ projectId, projectName }: UnpublishProjectProps) {
  const [confirming, setConfirming] = useState(false);
  const unpublish = useUnpublishProject(projectId);

  return (
    <>
      <button type="button" className="btn--danger btn--small" onClick={() => setConfirming(true)}>
        Unpublish
      </button>
      {unpublish.error !== null && (
        <span className="notice notice--alert" role="alert">
          Could not unpublish. {unpublish.error.message}
        </span>
      )}
      {confirming && (
        <UnpublishDialog
          projectName={projectName}
          isUnpublishing={unpublish.isPending}
          onUnpublish={() => unpublish.mutate(undefined, { onSettled: () => setConfirming(false) })}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  );
}
