import type { Poster, Wall } from '@pwe/shared';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { WallCanvas } from './WallCanvas.js';

afterEach(cleanup);

const wall: Wall = {
  id: 'w1',
  name: 'North',
  widthIn: 120,
  heightIn: 96,
  obstructions: [],
  backgroundColor: '#ffffff',
};

const posters: Poster[] = ['a', 'b'].map((id) => ({
  id,
  name: id,
  widthIn: 20,
  heightIn: 30,
  frameWidthIn: 1,
  frameColor: '#000000',
  shape: 'rect',
}));

const placements = [
  { posterId: 'a', centerXIn: 30, centerYIn: 50 },
  { posterId: 'b', centerXIn: 80, centerYIn: 50 },
];

function renderCanvas(highlight: { posterId: string; key: number } | null) {
  render(
    <WallCanvas
      wall={wall}
      posters={posters}
      placements={placements}
      viewport={{ width: 1400, height: 900, padding: 40 }}
      lengthMode="inches"
      onMove={() => {}}
      highlight={highlight}
    />,
  );
}

describe('WallCanvas locate highlight', () => {
  it('rings only the located poster', () => {
    renderCanvas({ posterId: 'b', key: 1 });
    expect(screen.getByTestId('poster-b-locate-ring')).toBeTruthy();
    expect(screen.queryByTestId('poster-a-locate-ring')).toBeNull();
  });

  it('draws no ring without a highlight', () => {
    renderCanvas(null);
    expect(screen.queryByTestId(/locate-ring/)).toBeNull();
  });
});
