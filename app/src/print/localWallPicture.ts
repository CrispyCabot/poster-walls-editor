import type { Placement, Poster, Wall } from '@pwe/shared';
import { localImageBlob } from '../local/localImages.js';
import { blobToDataUrl } from '../transfer/blobToDataUrl.js';

const JPEG_QUALITY = 0.85;

/** The browser's version of the API's renderWallPicture, for projects that live only on this device. */
export async function localWallPicture(wall: Wall, posters: Poster[], placements: Placement[]): Promise<Uint8Array> {
  const { PRINT_LONGEST_SIDE_PX, layoutWall, wallSvg } = await import('@pwe/print');
  const onWall = new Set(placements.map((p) => p.posterId));
  const layout = layoutWall(wall, posters.filter((p) => onWall.has(p.id)), placements, PRINT_LONGEST_SIDE_PX);
  const artwork = new Map<string, string>();
  for (const { poster } of layout.posters) {
    if (poster.imageKey !== undefined && !artwork.has(poster.id)) {
      artwork.set(poster.id, await blobToDataUrl(await localImageBlob(poster.imageKey)));
    }
  }

  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(wallSvg(wall, layout, artwork))}`;
  await image.decode();

  const left = Math.max(0, Math.round(layout.wall.x));
  const top = Math.max(0, Math.round(layout.wall.y));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.min(layout.width - left, Math.round(layout.wall.w)));
  canvas.height = Math.max(1, Math.min(layout.height - top, Math.round(layout.wall.h)));
  canvas.getContext('2d')!.drawImage(image, -left, -top);
  const jpeg = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob === null ? reject(new Error('Could not draw the wall in color.')) : resolve(blob)), 'image/jpeg', JPEG_QUALITY),
  );
  return new Uint8Array(await jpeg.arrayBuffer());
}
