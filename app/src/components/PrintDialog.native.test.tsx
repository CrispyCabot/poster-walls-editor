import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Downloads } from '../download/downloads.js';
import { saveToDownloads } from '../download/saveToDownloads.js';
import { shareBlob } from '../download/shareBlob.js';
import { PrintDialog } from './PrintDialog.js';

vi.mock('../platform.js', () => ({ isNativeApp: true }));
vi.mock('../download/saveToDownloads.js', () => ({ saveToDownloads: vi.fn() }));
vi.mock('../download/shareBlob.js', () => ({ shareBlob: vi.fn() }));
vi.mock('../download/downloads.js', () => ({ Downloads: { open: vi.fn() } }));

const pdf = { blob: new Blob(['%PDF'], { type: 'application/pdf' }), filename: 'parlor-dimensions.pdf' };
const saved = { uri: 'content://media/external/downloads/7', name: 'parlor-dimensions (1).pdf', inDownloads: true };

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PrintDialog in the Android app', () => {
  it('saves to Downloads, says where, and opens the saved file', async () => {
    vi.mocked(saveToDownloads).mockResolvedValue(saved);
    const onClose = vi.fn();
    render(<PrintDialog onPrint={() => Promise.resolve(pdf)} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save to Downloads' }));
    expect((await screen.findByRole('status')).textContent).toBe('Saved parlor-dimensions (1).pdf to Downloads.');
    expect(saveToDownloads).toHaveBeenCalledWith(pdf.blob, 'parlor-dimensions.pdf');
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Open PDF' }));
    expect(Downloads.open).toHaveBeenCalledWith({ uri: saved.uri, mimeType: 'application/pdf' });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('stays open with nothing saved when the Save dialog is backed out of', async () => {
    vi.mocked(saveToDownloads).mockResolvedValue(null);
    render(<PrintDialog onPrint={() => Promise.resolve(pdf)} onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save to Downloads' }));
    await waitFor(() => expect(saveToDownloads).toHaveBeenCalled());
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: 'Save to Downloads' })).toBeTruthy();
  });

  it('shares the PDF and closes', async () => {
    const onClose = vi.fn();
    render(<PrintDialog onPrint={() => Promise.resolve(pdf)} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(shareBlob).toHaveBeenCalledWith(pdf.blob, 'parlor-dimensions.pdf');
  });
});
