import type { Poster, Wall } from '@pwe/shared';
import { fitToViewport, wallToScreen } from '@pwe/layout-engine';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('WallCanvas snapping', () => {
  const viewport = { width: 1400, height: 900, padding: 40 };

  beforeEach(() => {
    vi.stubGlobal(
      'DOMPoint',
      class {
        constructor(
          public x: number,
          public y: number,
        ) {}
        matrixTransform() {
          return this;
        }
      },
    );
    SVGSVGElement.prototype.getScreenCTM = () => ({ inverse: () => ({}) }) as DOMMatrix;
    Element.prototype.setPointerCapture = () => {};
  });

  afterEach(() => vi.unstubAllGlobals());

  // b's left frame edge is at 69in, so a (22in wide) snaps its right edge there at centre 58in.
  function dragAToX(xIn: number, altKey: boolean): number | undefined {
    const onMove = vi.fn();
    render(
      <WallCanvas
        wall={wall}
        posters={posters}
        placements={placements}
        viewport={viewport}
        lengthMode="inches"
        onMove={onMove}
      />,
    );
    const size = { width: wall.widthIn, height: wall.heightIn };
    const target = wallToScreen({ x: xIn, y: 50 }, size, fitToViewport(size, viewport));
    const svg = screen.getByRole('img');
    fireEvent.pointerDown(screen.getByTestId('poster-a'), { pointerId: 1 });
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: target.x, clientY: target.y, altKey });
    fireEvent.pointerUp(svg, { pointerId: 1 });
    return onMove.mock.calls[0]?.[1];
  }

  it('snaps to a nearby poster edge', () => {
    expect(dragAToX(57.5, false)).toBeCloseTo(58);
  });

  it('places freely while Alt is held', () => {
    expect(dragAToX(57.5, true)).toBeCloseTo(57.5);
  });
});
