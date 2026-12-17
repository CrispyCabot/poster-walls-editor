import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Link, RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard.js';

afterEach(cleanup);

function Editor() {
  const [dirty, setDirty] = useState(false);
  const blocker = useUnsavedChangesGuard(dirty);
  return (
    <>
      <button type="button" onClick={() => setDirty(true)}>Change</button>
      <Link to="/elsewhere">Leave</Link>
      {blocker.state === 'blocked' && (
        <>
          <button type="button" onClick={blocker.proceed}>Discard</button>
          <button type="button" onClick={blocker.reset}>Stay</button>
        </>
      )}
    </>
  );
}

function renderAt() {
  const router = createMemoryRouter([
    { path: '/projects/p', element: <Editor /> },
    { path: '/elsewhere', element: <p>Elsewhere</p> },
  ], { initialEntries: ['/projects/p'] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('useUnsavedChangesGuard', () => {
  it('lets navigation through while nothing is changed', async () => {
    renderAt();
    await act(async () => fireEvent.click(screen.getByText('Leave')));
    expect(screen.getByText('Elsewhere')).toBeTruthy();
  });

  it('holds navigation with unsaved changes until discarded', async () => {
    const router = renderAt();
    fireEvent.click(screen.getByText('Change'));
    await act(async () => fireEvent.click(screen.getByText('Leave')));
    expect(router.state.location.pathname).toBe('/projects/p');

    await act(async () => fireEvent.click(screen.getByText('Stay')));
    expect(screen.queryByText('Discard')).toBeNull();

    await act(async () => fireEvent.click(screen.getByText('Leave')));
    await act(async () => fireEvent.click(screen.getByText('Discard')));
    expect(screen.getByText('Elsewhere')).toBeTruthy();
  });

  it('asks the browser to confirm closing the page with unsaved changes', () => {
    renderAt();
    fireEvent.click(screen.getByText('Change'));
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});
