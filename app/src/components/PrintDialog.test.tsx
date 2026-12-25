import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { saveBlob } from '../download/saveBlob.js';
import { PrintDialog } from './PrintDialog.js';

vi.mock('../download/saveBlob.js', () => ({ saveBlob: vi.fn() }));

const pdf = { blob: new Blob(['%PDF'], { type: 'application/pdf' }), filename: 'parlor-dimensions.pdf' };

beforeAll(() => {
  // jsdom has no modal dialog support.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

afterEach(cleanup);

describe('PrintDialog', () => {
  it('downloads dimensions in black and white by default', async () => {
    const onPrint = vi.fn().mockResolvedValue(pdf);
    const onClose = vi.fn();
    render(<PrintDialog onPrint={onPrint} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onPrint).toHaveBeenCalledWith({ color: false, dimensions: true, rounding: 16 });
    expect(saveBlob).toHaveBeenCalledWith(pdf.blob, 'parlor-dimensions.pdf');
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
  });

  it('passes the chosen options and needs at least one', () => {
    const onPrint = vi.fn().mockResolvedValue(pdf);
    render(<PrintDialog onPrint={onPrint} onClose={() => undefined} />);
    fireEvent.change(screen.getByRole('combobox', { name: /Round to the nearest/ }), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Dimensions' }));
    expect((screen.getByRole('combobox', { name: /Round to the nearest/ }) as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Download PDF' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('switch', { name: 'Color' }));
    expect(screen.getByRole('switch', { name: 'Color' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    expect(onPrint).toHaveBeenCalledWith({ color: true, dimensions: false, rounding: 4 });
  });

  it('shows the error and stays open when the PDF fails', async () => {
    const onClose = vi.fn();
    render(<PrintDialog onPrint={() => Promise.reject(new Error('boom'))} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Could not generate the PDF. boom');
    expect(onClose).not.toHaveBeenCalled();
  });
});
