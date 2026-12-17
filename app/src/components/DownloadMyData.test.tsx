import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { fetchAccountExport } from '../api/fetchAccountExport.js';
import { saveBlob } from '../download/saveBlob.js';
import { DownloadMyData } from './DownloadMyData.js';

vi.mock('../auth/AuthProvider.js', () => ({ useAuth: () => ({ accessToken: 'token-abc' }) }));
vi.mock('../api/fetchAccountExport.js', () => ({ fetchAccountExport: vi.fn() }));
vi.mock('../download/saveBlob.js', () => ({ saveBlob: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('DownloadMyData', () => {
  it('saves the export under the name the API gives', async () => {
    const blob = new Blob(['{}'], { type: 'application/json' });
    vi.mocked(fetchAccountExport).mockResolvedValue({ blob, filename: 'poster-walls-export-2026-12-17.json' });
    render(<DownloadMyData />);
    fireEvent.click(screen.getByRole('button', { name: 'Download my data' }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(blob, 'poster-walls-export-2026-12-17.json'));
    expect(fetchAccountExport).toHaveBeenCalledWith('token-abc');
  });

  it("shows the API's reason when the export is refused", async () => {
    vi.mocked(fetchAccountExport).mockRejectedValue(new ApiError(413, 'export_too_large', 'Email support.'));
    render(<DownloadMyData />);
    fireEvent.click(screen.getByRole('button', { name: 'Download my data' }));
    expect(await screen.findByText('Email support.')).toBeTruthy();
    expect(saveBlob).not.toHaveBeenCalled();
  });
});
