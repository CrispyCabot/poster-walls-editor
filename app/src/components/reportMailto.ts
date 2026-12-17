import { COPYRIGHT_URL, SUPPORT_EMAIL } from './legalLinks.js';

/** Lines are joined with CRLF, which RFC 6068 asks for in a mailto body. */
export function reportMailto(project: { id: string; name: string }, origin: string): string {
  const subject = `Report: ${project.name}`;
  const body = [
    `Project: ${project.name}`,
    `Link: ${origin}/projects/${project.id}`,
    `Project ID: ${project.id}`,
    '',
    'Reason for reporting:',
    '',
    '',
    `For a copyright claim, the copyright policy (${COPYRIGHT_URL}) lists what a notice must include and asks for the subject "Copyright notice".`,
  ].join('\r\n');
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
