import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteLocalProject, listLocalProjects } from '../local/localProjects.js';
import { ProjectsRoute } from './ProjectsRoute.js';

vi.mock('../auth/AuthProvider.js', () => ({
  useAuth: () => ({ status: 'signed-out', accessToken: null, sub: null, signOut: async () => undefined }),
}));

Object.defineProperty(navigator, 'storage', { value: { persist: async () => true } });

afterEach(async () => {
  cleanup();
  for (const project of await listLocalProjects()) await deleteLocalProject(project.id);
});

function renderRoute() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ProjectsRoute />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('the projects page without an account', () => {
  it('starts a project on this device and offers an account to keep it', async () => {
    renderRoute();
    expect(await screen.findByText(/Projects you make without an account are saved only in this browser/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Make a free account' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'Hallway' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create project' }));

    expect(await screen.findByRole('link', { name: 'Hallway' })).toHaveAttribute('href', expect.stringMatching(/^\/projects\/local-/));
    expect(await screen.findByText('Free plan · 1 of 5 projects · 0 of 5 images')).toBeInTheDocument();
  });
});
