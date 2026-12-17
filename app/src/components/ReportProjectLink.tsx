import { COPYRIGHT_URL } from './legalLinks.js';
import type { ReportProjectLinkProps } from './ReportProjectLinkProps.js';
import { reportMailto } from './reportMailto.js';

export function ReportProjectLink({ projectId, projectName }: ReportProjectLinkProps) {
  return (
    <p className="muted reportline">
      <a href={reportMailto({ id: projectId, name: projectName }, window.location.origin)}>Report this project</a>
      {' · '}
      <a href={COPYRIGHT_URL}>Copyright policy</a>
    </p>
  );
}
