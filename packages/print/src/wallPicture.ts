import { fitToViewport, outerSize, wallToScreen } from '@pwe/layout-engine';
import type { Obstruction, Placement, Poster, Wall } from '@pwe/shared';
import type { WallLayout } from './WallLayout.js';

export const SNAPSHOT_LONGEST_SIDE_PX = 1200;
export const PRINT_LONGEST_SIDE_PX = 2000;
const PADDING_PX = 16;

const KIND_FILL: Record<Obstruction['kind'], string> = {
  door: '#d6d6d6',
  window: '#ededed',
  outlet: '#c4c4c4',
  generic: '#dcdcdc',
};

export function layoutWall(
  wall: Wall,
  posters: Poster[],
  placements: Placement[],
  longestSidePx = SNAPSHOT_LONGEST_SIDE_PX,
): WallLayout {
  const size = { width: wall.widthIn, height: wall.heightIn };
  const scale = (longestSidePx - PADDING_PX * 2) / Math.max(size.width, size.height);
  const viewport = {
    width: Math.round(size.width * scale + PADDING_PX * 2),
    height: Math.round(size.height * scale + PADDING_PX * 2),
    padding: PADDING_PX,
  };
  const fit = fitToViewport(size, viewport);
  const topLeft = wallToScreen({ x: 0, y: wall.heightIn }, size, fit);
  const byId = new Map(posters.map((p) => [p.id, p]));

  return {
    width: viewport.width,
    height: viewport.height,
    wall: { x: topLeft.x, y: topLeft.y, w: wall.widthIn * fit.scale, h: wall.heightIn * fit.scale },
    obstructions: wall.obstructions.map((o) => {
      const corner = wallToScreen({ x: o.xIn, y: o.yIn + o.heightIn }, size, fit);
      return { kind: o.kind, x: corner.x, y: corner.y, w: o.widthIn * fit.scale, h: o.heightIn * fit.scale };
    }),
    posters: placements.flatMap((placement) => {
      const poster = byId.get(placement.posterId);
      if (poster === undefined) return [];
      const outer = outerSize({ width: poster.widthIn, height: poster.heightIn, frameWidth: poster.frameWidthIn });
      const corner = wallToScreen({ x: placement.centerXIn - outer.width / 2, y: placement.centerYIn + outer.height / 2 }, size, fit);
      const w = outer.width * fit.scale;
      const h = outer.height * fit.scale;
      const inset = poster.frameWidthIn * fit.scale;
      return [{ poster, x: corner.x, y: corner.y, w, h, art: { x: corner.x + inset, y: corner.y + inset, w: Math.max(0, w - inset * 2), h: Math.max(0, h - inset * 2) } }];
    }),
  };
}

const esc = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n: number) => Number(n.toFixed(2));

function shapeOf(shape: Poster['shape'], x: number, y: number, w: number, h: number, attrs: string): string {
  if (shape === 'circle') return `<ellipse cx="${num(x + w / 2)}" cy="${num(y + h / 2)}" rx="${num(w / 2)}" ry="${num(h / 2)}" ${attrs}/>`;
  if (shape === 'diamond') {
    const points = [
      [x + w / 2, y],
      [x + w, y + h / 2],
      [x + w / 2, y + h],
      [x, y + h / 2],
    ];
    return `<polygon points="${points.map((p) => p.map(num).join(',')).join(' ')}" ${attrs}/>`;
  }
  return `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" ${attrs}/>`;
}

export function wallSvg(wall: Wall, layout: WallLayout, artwork: Map<string, string>): string {
  const hung = layout.posters.map(({ poster, x, y, w, h, art }, index) => {
    const href = artwork.get(poster.id);
    const clipId = `clip-${index}`;
    const inner =
      href === undefined
        ? shapeOf(poster.shape, art.x, art.y, art.w, art.h, 'fill="#ffffff"')
        : `<clipPath id="${clipId}">${shapeOf(poster.shape, art.x, art.y, art.w, art.h, '')}</clipPath>` +
          `<image href="${href}" x="${num(art.x)}" y="${num(art.y)}" width="${num(art.w)}" height="${num(art.h)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>`;
    return (
      shapeOf(poster.shape, x, y, w, h, `fill="${esc(poster.frameColor)}"`) +
      inner +
      shapeOf(poster.shape, x, y, w, h, 'fill="none" stroke="#000000" stroke-opacity="0.3"')
    );
  });

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${layout.width}" height="${layout.height}" viewBox="0 0 ${layout.width} ${layout.height}">` +
    `<rect width="100%" height="100%" fill="#ffffff"/>` +
    shapeOf('rect', layout.wall.x, layout.wall.y, layout.wall.w, layout.wall.h, `fill="${esc(wall.backgroundColor)}" stroke="#000000"`) +
    layout.obstructions.map((o) => shapeOf('rect', o.x, o.y, o.w, o.h, `fill="${KIND_FILL[o.kind]}" stroke="#000000"`)).join('') +
    hung.join('') +
    '</svg>'
  );
}
