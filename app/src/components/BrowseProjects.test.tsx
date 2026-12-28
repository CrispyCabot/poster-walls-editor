import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowseProjects } from './BrowseProjects.js';

const browse = vi.fn();
vi.mock('../api/queries.js', () => ({
  useBrowsePublic: (query: unknown) => {
    browse(query);
    return { data: { projects: [], total: 40, truncated: false }, isLoading: false, error: null };
  },
}));

afterEach(() => {
  cleanup();
  browse.mockClear();
});

function Address() {
  const { search } = useLocation();
  return <output aria-label="address">{search}</output>;
}

function renderAt(entry: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[entry]}>
        <BrowseProjects />
        <Address />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('browsing public walls', () => {
  it('reopens on the page and search in the address', () => {
    renderAt('/?q=hall&page=3');
    expect(browse).toHaveBeenLastCalledWith({ q: 'hall', widthIn: '', heightIn: '', offset: 24, limit: 12 });
    expect(screen.getByText('Page 3 of 4')).toBeInTheDocument();
  });

  it('keeps the page in the address so going back returns to it', () => {
    renderAt('/');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByLabelText('address')).toHaveTextContent('?page=2');
    expect(browse).toHaveBeenLastCalledWith({ q: '', widthIn: '', heightIn: '', offset: 12, limit: 12 });
  });
});
