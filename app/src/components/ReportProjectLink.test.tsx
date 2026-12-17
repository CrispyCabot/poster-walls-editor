import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { COPYRIGHT_URL } from './legalLinks.js';
import { ReportProjectLink } from './ReportProjectLink.js';
import { reportMailto } from './reportMailto.js';

afterEach(cleanup);

function parse(href: string) {
  const url = new URL(href);
  return { to: url.pathname, subject: url.searchParams.get('subject'), body: url.searchParams.get('body') };
}

describe('reportMailto', () => {
  it('addresses support with the project name, link and a line for the reason', () => {
    const { to, subject, body } = parse(reportMailto({ id: 'proj-1', name: 'Living room & hall' }, 'https://poster-editor.chrisbridewell.dev'));
    expect(to).toBe('support@chrisbridewell.dev');
    expect(subject).toBe('Report: Living room & hall');
    expect(body?.split('\r\n')).toEqual([
      'Project: Living room & hall',
      'Link: https://poster-editor.chrisbridewell.dev/projects/proj-1',
      'Project ID: proj-1',
      '',
      'Reason for reporting:',
      '',
      '',
      `For a copyright claim, the copyright policy (${COPYRIGHT_URL}) lists what a notice must include and asks for the subject "Copyright notice".`,
    ]);
  });

  it('encodes spaces as %20, which mail clients read as spaces', () => {
    expect(reportMailto({ id: 'p', name: 'A B' }, 'https://x.test')).toContain('subject=Report%3A%20A%20B');
  });
});

describe('ReportProjectLink', () => {
  it('links the report to the current site and shows the copyright policy', () => {
    render(<ReportProjectLink projectId="proj-1" projectName="Gallery" />);
    const report = screen.getByRole('link', { name: 'Report this project' });
    const { body } = parse(report.getAttribute('href')!);
    expect(body).toContain(`Link: ${window.location.origin}/projects/proj-1`);
    expect(screen.getByRole('link', { name: 'Copyright policy' }).getAttribute('href')).toBe(COPYRIGHT_URL);
  });
});
