import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProjectView } from './api/ProjectView.js';
import { GalleryImageButton } from './components/GalleryImageButton.js';
import { OfflineSwitch } from './offline/OfflineSwitch.js';
import { OfflineProject } from './routes/OfflineProject.js';

vi.mock('./platform.js', () => ({ isNativeApp: true }));

const view: ProjectView = {
  project: { id: 'p1', name: 'Living room', visibility: 'private', updatedAt: '2026-12-17T00:00:00.000Z' },
  walls: [],
  posters: [],
  placementsByWall: {},
  wallPhotos: {},
  isOwner: true,
  canUnpublish: false,
};

vi.mock('./offline/offlineStore.js', () => ({
  offlineImageUrl: () => undefined,
  loadSavedProjectView: async (id: string) => (id === 'p1' ? { savedAt: '2026-12-17T15:00:00.000Z', view } : null),
}));

const chooseFromGallery = vi.fn();
vi.mock('@capacitor/camera', () => ({
  Camera: { chooseFromGallery: (...args: unknown[]) => chooseFromGallery(...args) },
  MediaTypeSelection: { Photo: 'photo' },
}));

function renderApp(ui: React.ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
});

describe('offline in the Android app', () => {
  it('switches to the offline screen when the connection drops', async () => {
    renderApp(<OfflineSwitch online={<p>online page</p>} offline={<p>offline page</p>} />);
    expect(screen.getByText('online page')).toBeInTheDocument();

    act(() => onlineManager.setOnline(false));
    expect(await screen.findByText('offline page')).toBeInTheDocument();
  });

  it('shows the saved copy of a project without an Edit button', async () => {
    renderApp(<OfflineProject id="p1" />);

    expect(await screen.findByRole('heading', { name: 'Living room' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent("You're offline");
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('says when a project was never saved on the phone', async () => {
    renderApp(<OfflineProject id="p2" />);

    expect(await screen.findByText(/isn't saved on this phone/)).toBeInTheDocument();
  });
});

describe('choosing a picture in the Android app', () => {
  it('passes on the photo chosen in the gallery', async () => {
    chooseFromGallery.mockResolvedValue({ results: [{ webPath: 'data:image/jpeg;base64,AAAA' }] });
    const onFileChange = vi.fn();
    render(<GalleryImageButton id="img" label="Choose a picture" onFileChange={onFileChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Choose a picture' }));

    await waitFor(() => expect(onFileChange).toHaveBeenCalledOnce());
    expect(onFileChange.mock.calls[0]![0]).toMatchObject({ name: 'photo.jpeg', type: 'image/jpeg' });
  });

  it('does nothing when the gallery is closed without a choice', async () => {
    chooseFromGallery.mockRejectedValue(Object.assign(new Error('canceled'), { code: 'OS-PLUG-CAMR-0020' }));
    const onFileChange = vi.fn();
    render(<GalleryImageButton id="img" label="Choose a picture" onFileChange={onFileChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Choose a picture' }));

    await waitFor(() => expect(chooseFromGallery).toHaveBeenCalled());
    expect(onFileChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
