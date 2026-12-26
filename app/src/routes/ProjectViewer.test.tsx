import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProjectView } from '../api/queries.js';
import { ProjectViewer } from './ProjectViewer.js';

vi.mock('../components/WallCanvas.js', () => ({ WallCanvas: () => null }));
vi.mock('../config.js', () => ({ getConfig: () => ({ imageBaseUrl: 'https://images.test' }) }));

afterEach(cleanup);

const wall = { widthIn: 120, heightIn: 96, obstructions: [], backgroundColor: '#FFFFFF' };
const poster = { widthIn: 18, heightIn: 24, frameWidthIn: 1, frameColor: '#000000', shape: 'rect' as const };

const view: ProjectView = {
  project: { id: 'p1', name: 'Parlor', visibility: 'public', updatedAt: '2026-12-23T00:00:00.000Z' },
  walls: [
    { id: 'w1', name: 'Primary Wall', ...wall },
    { id: 'w2', name: 'Side Wall', ...wall },
  ],
  posters: [
    { id: 'a', name: 'Alpha', ...poster },
    { id: 'b', name: 'Bravo', ...poster },
    { id: 'c', name: 'Charlie', ...poster },
  ],
  placementsByWall: {
    w1: [{ posterId: 'a', centerXIn: 30, centerYIn: 50 }],
    w2: [{ posterId: 'b', centerXIn: 30, centerYIn: 50 }],
  },
  wallPhotos: {},
  isOwner: false,
  canUnpublish: false,
};

function postersListed() {
  const heading = screen.getByRole('heading', { name: 'Posters on this wall' });
  const list = heading.nextElementSibling as HTMLElement;
  return within(list).getAllByRole('listitem').map((item) => item.querySelector('.item__name')?.textContent);
}

describe('ProjectViewer', () => {
  it('lists only the posters placed on the wall being shown', () => {
    render(<ProjectViewer view={view} />, { wrapper: MemoryRouter });
    expect(postersListed()).toEqual(['Alpha']);

    fireEvent.click(screen.getByRole('button', { name: 'Side Wall' }));
    expect(postersListed()).toEqual(['Bravo']);
  });

  it('shows visitors the finished photo of the wall being shown', () => {
    const wallPhotos = { w1: { imageKey: 'uploads/u1/wall-photos/w1.webp', uploadedAt: '2026-12-24T00:00:00.000Z' } };
    render(<ProjectViewer view={{ ...view, wallPhotos }} />, { wrapper: MemoryRouter });
    expect(screen.getByRole('img', { name: 'Primary Wall after hanging' })).toHaveAttribute(
      'src',
      'https://images.test/i/uploads/u1/wall-photos/w1.webp',
    );
    expect(screen.queryByRole('button', { name: 'Remove photo' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Side Wall' }));
    expect(screen.queryByRole('heading', { name: 'Finished wall' })).toBeNull();
  });

  it('leaves out the list for a wall with nothing placed', () => {
    render(<ProjectViewer view={{ ...view, placementsByWall: {} }} />, { wrapper: MemoryRouter });
    expect(screen.queryByRole('heading', { name: 'Posters on this wall' })).toBeNull();
  });
});
