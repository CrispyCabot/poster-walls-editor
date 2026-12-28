import { type DrawnPoster, PRINT_LONGEST_SIDE_PX, type WallLayout, layoutWall, wallSvg } from '@pwe/print';
import { type Placement, type Poster, type Wall, imagePath } from '@pwe/shared';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { Resvg, initWasm as initResvg } from '@resvg/resvg-wasm';
import sharp from 'sharp';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_INPUT_PIXELS = 50_000_000;
const MAX_ARTWORKS = 60;

export type ImageFetcher = (imageKey: string) => Promise<Uint8Array | null>;

export function cloudFrontImageFetcher(baseUrl: string | undefined): ImageFetcher {
  return async (imageKey) => {
    if (baseUrl === undefined || baseUrl === '') return null;
    try {
      const res = await fetch(`${baseUrl.replace(/\/$/, '')}/i/${imagePath(imageKey)}`, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) return null;
      const bytes = new Uint8Array(await res.arrayBuffer());
      return bytes.length > MAX_IMAGE_BYTES ? null : bytes;
    } catch {
      return null;
    }
  };
}

const wasmFile = (specifier: string) => readFile(createRequire(import.meta.url).resolve(specifier));

let resvgReady: Promise<void> | undefined;

const ensureResvg = () => (resvgReady ??= wasmFile('@resvg/resvg-wasm/index_bg.wasm').then(initResvg));

async function fitArtwork(bytes: Uint8Array, width: number, height: number): Promise<string | null> {
  try {
    const png = await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize(Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height)), { fit: 'cover' })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString('base64')}`;
  } catch {
    return null;
  }
}

export async function loadArtwork(layout: WallLayout, fetchImage: ImageFetcher): Promise<Map<string, string>> {
  const boxes = new Map<string, { poster: Poster; art: DrawnPoster['art'] }>();
  for (const { poster, art } of layout.posters) {
    if (poster.imageKey !== undefined && !boxes.has(poster.id) && boxes.size < MAX_ARTWORKS) boxes.set(poster.id, { poster, art });
  }
  const artwork = new Map<string, string>();
  for (const { poster, art } of boxes.values()) {
    const bytes = await fetchImage(poster.imageKey!);
    const uri = bytes === null ? null : await fitArtwork(bytes, art.w, art.h);
    if (uri !== null) artwork.set(poster.id, uri);
  }
  return artwork;
}

export async function renderPng(svg: string): Promise<Uint8Array> {
  await ensureResvg();
  const resvg = new Resvg(svg);
  try {
    const image = resvg.render();
    try {
      return image.asPng();
    } finally {
      image.free();
    }
  } finally {
    resvg.free();
  }
}

/** The wall alone, cropped to its edges, with artwork drawn in: a JPEG for the color printout. */
export async function renderWallPicture(
  wall: Wall,
  posters: Poster[],
  placements: Placement[],
  fetchImage: ImageFetcher,
): Promise<Uint8Array> {
  const onWall = new Set(placements.map((p) => p.posterId));
  const layout = layoutWall(wall, posters.filter((p) => onWall.has(p.id)), placements, PRINT_LONGEST_SIDE_PX);
  const png = await renderPng(wallSvg(wall, layout, await loadArtwork(layout, fetchImage)));
  const left = Math.max(0, Math.round(layout.wall.x));
  const top = Math.max(0, Math.round(layout.wall.y));
  const jpeg = await sharp(png)
    .extract({
      left,
      top,
      width: Math.max(1, Math.min(layout.width - left, Math.round(layout.wall.w))),
      height: Math.max(1, Math.min(layout.height - top, Math.round(layout.wall.h))),
    })
    .jpeg({ quality: 85 })
    .toBuffer();
  return new Uint8Array(jpeg);
}
