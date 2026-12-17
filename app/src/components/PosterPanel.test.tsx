import type { Poster } from '@pwe/shared';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import type { PosterLocation } from './PosterLocation.js';
import { PosterPanel, type PosterPanelProps } from './PosterPanel.js';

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

const poster = (id: string, name: string): Poster => ({
  id,
  name,
  widthIn: 24,
  heightIn: 36,
  frameWidthIn: 1,
  frameColor: '#000000',
  shape: 'rect',
});

const spot = (wallId: string, wallName: string, x = 10, y = 20): PosterLocation => ({
  wallId,
  wallName,
  centerXIn: x,
  centerYIn: y,
});

function renderPanel(overrides: Partial<PosterPanelProps> = {}) {
  const props: PosterPanelProps = {
    posters: [poster('a', 'Alien'), poster('b', 'Blade Runner'), poster('c', 'Casablanca')],
    placedIds: new Set(['a']),
    locations: new Map([
      ['a', [spot('w1', 'North')]],
      ['b', [spot('w2', 'South', 30, 40), spot('w3', 'East', 50, 60)]],
    ]),
    duplicateWalls: new Map(),
    lengthMode: 'inches',
    isAdding: false,
    onAdd: vi.fn(),
    onDelete: vi.fn(),
    onPlace: vi.fn(),
    onRemoveFromWall: vi.fn(),
    onLocate: vi.fn(),
    onUpload: vi.fn(async () => 'uploaded-key'),
    onUpdate: vi.fn(async () => {}),
    upgradeHint: null,
    ...overrides,
  };
  render(<PosterPanel {...props} />);
  return props;
}

describe('PosterPanel', () => {
  it('filters posters by name', () => {
    renderPanel();
    fireEvent.change(screen.getByLabelText('Search posters'), { target: { value: 'blade' } });

    expect(screen.queryByText('Alien')).toBeNull();
    expect(screen.getByText('Blade Runner')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Search posters'), { target: { value: 'zzz' } });
    expect(screen.getByText('No posters match "zzz".')).toBeTruthy();
  });

  it('outlines posters on this wall green and unhung posters yellow', () => {
    renderPanel();
    expect(screen.getByTestId('poster-chip-a').className).toContain('poster-chip--here');
    expect(screen.getByTestId('poster-chip-b').className).not.toMatch(/--here|--unplaced/);
    expect(screen.getByTestId('poster-chip-c').className).toContain('poster-chip--unplaced');
  });

  it('offers only Hang or Take down besides locate and edit', () => {
    const props = renderPanel();
    const chip = within(screen.getByTestId('poster-chip-c'));

    expect(chip.getAllByRole('button').map((b) => b.textContent || b.getAttribute('aria-label'))).toEqual([
      'Edit Casablanca',
      'Hang',
    ]);
    fireEvent.click(chip.getByText('Hang'));
    expect(props.onPlace).toHaveBeenCalledWith('c');

    fireEvent.click(within(screen.getByTestId('poster-chip-a')).getByText('Take down'));
    expect(props.onRemoveFromWall).toHaveBeenCalledWith('a');
  });

  it('locates a poster hung in one place straight away', () => {
    const props = renderPanel();
    fireEvent.click(screen.getByLabelText('Locate Alien'));
    expect(props.onLocate).toHaveBeenCalledWith('a', spot('w1', 'North'));
  });

  it('asks which placement when a poster hangs in several places', () => {
    const props = renderPanel();
    fireEvent.click(screen.getByLabelText('Locate Blade Runner'));
    expect(props.onLocate).not.toHaveBeenCalled();

    const items = screen.getAllByRole('menuitem');
    expect(items.map((i) => i.textContent)).toEqual([
      'South30" from left, 40" up',
      'East50" from left, 60" up',
    ]);
    fireEvent.click(items[1]!);
    expect(props.onLocate).toHaveBeenCalledWith('b', spot('w3', 'East', 50, 60));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('edits a poster with the usual fields and an image', async () => {
    const props = renderPanel();
    fireEvent.click(screen.getByLabelText('Edit Alien'));

    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Name'), { target: { value: 'Aliens' } });
    fireEvent.change(dialog.getByLabelText('Width (in)'), { target: { value: '27' } });
    fireEvent.change(dialog.getByLabelText('Frame colour'), { target: { value: '#ffffff' } });
    const file = new File(['x'], 'aliens.png', { type: 'image/png' });
    fireEvent.change(dialog.getByLabelText('Image'), { target: { files: [file] } });
    fireEvent.click(dialog.getByText('Save'));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(props.onUpload).toHaveBeenCalledWith(file);
    expect(props.onUpdate).toHaveBeenCalledWith('a', {
      name: 'Aliens',
      widthIn: 27,
      heightIn: 36,
      frameWidthIn: 1,
      frameColor: '#ffffff',
      shape: 'rect',
      imageKey: 'uploaded-key',
    });
  });

  it('keeps the dialog open and shows the error when saving fails', async () => {
    renderPanel({ onUpdate: vi.fn(async () => Promise.reject(new Error('Conflict'))) });
    fireEvent.click(screen.getByLabelText('Edit Alien'));
    fireEvent.click(within(screen.getByRole('dialog')).getByText('Save'));

    expect((await screen.findByRole('alert')).textContent).toBe('Could not save the poster. Conflict');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('deletes a poster from the edit dialog', () => {
    const props = renderPanel();
    fireEvent.click(screen.getByLabelText('Edit Casablanca'));
    fireEvent.click(within(screen.getByRole('dialog')).getByText('Delete poster'));

    expect(props.onDelete).toHaveBeenCalledWith('c');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('plan limits', () => {
  it('shows usage and swaps the add form for the reason when adding is blocked', () => {
    renderPanel({
      usageNote: '50 of 50 posters',
      blockedReason: 'The Free plan allows 50 posters per project. Delete one to add another.',
    });
    expect(screen.getByText('50 of 50 posters')).toBeTruthy();
    expect(screen.getByText(/allows 50 posters per project/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add poster' })).toBeNull();
  });

  it('follows an upload refused for the image limit with the upgrade hint', async () => {
    renderPanel({
      onUpload: vi.fn(async () => Promise.reject(new ApiError(429, 'limit_reached', 'The Free plan allows 5 uploaded images.'))),
      upgradeHint: <a href="/account">Upgrade to Pro</a>,
    });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Jaws' } });
    fireEvent.change(screen.getByLabelText('Image (optional)'), {
      target: { files: [new File(['x'], 'jaws.png', { type: 'image/png' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add poster' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Could not upload that image. The Free plan allows 5 uploaded images.Upgrade to Pro');
    expect(within(alert).getByRole('link', { name: 'Upgrade to Pro' })).toBeTruthy();
  });
});
