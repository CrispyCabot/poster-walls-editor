import type { Obstruction, Placement, Poster, Wall } from '@pwe/shared';
import { PDFDocument, PDFName, PDFRawStream, StandardFonts } from 'pdf-lib';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildDimensionsPdf, printoutFileName, wallDimensionRows, wrapText } from './dimensionsPdf.js';

function makeWall(overrides: Partial<Wall> & Pick<Wall, 'id' | 'name'>): Wall {
  return {
    widthIn: 96,
    heightIn: 96,
    obstructions: [],
    backgroundColor: '#FFFFFF',
    ...overrides,
  };
}

function makePoster(overrides: Partial<Poster> & Pick<Poster, 'id' | 'name'>): Poster {
  return {
    widthIn: 24,
    heightIn: 36,
    frameWidthIn: 1,
    frameColor: '#000000',
    shape: 'rect',
    ...overrides,
  };
}

describe('buildDimensionsPdf', () => {
  it('produces one page per wall when nothing overflows', async () => {
    const walls = [
      makeWall({ id: 'w1', name: 'North wall' }),
      makeWall({ id: 'w2', name: 'South wall', widthIn: 144, heightIn: 48 }),
    ];
    const posters: Poster[] = [makePoster({ id: 'p1', name: 'Blade Runner' })];
    const placementsByWall: Record<string, Placement[]> = {
      w1: [{ posterId: 'p1', centerXIn: 48, centerYIn: 57 }],
      w2: [],
    };

    const bytes = await buildDimensionsPdf(walls, posters, placementsByWall, 'inches');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
  });

  it('gives a wider-than-tall wall a landscape page', async () => {
    const walls = [makeWall({ id: 'w1', name: 'Long wall', widthIn: 240, heightIn: 96 })];
    const bytes = await buildDimensionsPdf(walls, [], { w1: [] }, 'inches');
    const doc = await PDFDocument.load(bytes);
    const page = doc.getPage(0);
    expect(page.getWidth()).toBeGreaterThan(page.getHeight());
  });

  it('gives a taller-than-wide wall a portrait page', async () => {
    const walls = [makeWall({ id: 'w1', name: 'Narrow wall', widthIn: 48, heightIn: 96 })];
    const bytes = await buildDimensionsPdf(walls, [], { w1: [] }, 'inches');
    const doc = await PDFDocument.load(bytes);
    const page = doc.getPage(0);
    expect(page.getHeight()).toBeGreaterThan(page.getWidth());
  });

  it('spills a long poster table onto a continuation page', async () => {
    const wall = makeWall({ id: 'w1', name: 'Gallery wall', widthIn: 400, heightIn: 96 });
    const posters: Poster[] = Array.from({ length: 60 }, (_, i) =>
      makePoster({ id: `p${i}`, name: `Poster ${i}` }),
    );
    const placements: Placement[] = posters.map((p, i) => ({
      posterId: p.id,
      centerXIn: 5 + i * 6,
      centerYIn: 30,
    }));

    const bytes = await buildDimensionsPdf([wall], posters, { w1: placements }, 'inches');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
  });

  it('handles a wall with no posters without throwing', async () => {
    const wall = makeWall({ id: 'w1', name: 'Empty wall' });
    const bytes = await buildDimensionsPdf([wall], [], { w1: [] }, 'inches');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });

  it('includes obstructions on the page without erroring', async () => {
    const obstruction: Obstruction = {
      id: 'o1',
      kind: 'door',
      label: 'Front door',
      xIn: 10,
      yIn: 0,
      widthIn: 30,
      heightIn: 80,
    };
    const wall = makeWall({ id: 'w1', name: 'Entry wall', obstructions: [obstruction] });
    const poster = makePoster({ id: 'p1', name: 'Map' });
    const placements: Placement[] = [{ posterId: 'p1', centerXIn: 70, centerYIn: 57 }];

    const bytes = await buildDimensionsPdf([wall], [poster], { w1: placements }, 'inches');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });
});

const TINY_JPEG = new Uint8Array(
  Buffer.from(
  '/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCWAAqu/9k=',
    'base64',
  ),
);

const hex = (text: string) => Buffer.from(text, 'latin1').toString('hex').toUpperCase();

async function pageText(bytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(bytes);
  return doc.context
    .enumerateIndirectObjects()
    .flatMap(([, object]) =>
      object instanceof PDFRawStream && object.dict.lookup(PDFName.of('Filter')) === PDFName.of('FlateDecode')
        ? [inflateSync(object.contents).toString('latin1')]
        : [],
    )
    .join('');
}

describe('buildDimensionsPdf without dimensions', () => {
  it('prints one page per wall, turned to match the wall', async () => {
    const walls = [
      makeWall({ id: 'w1', name: 'Wide', widthIn: 140, heightIn: 96 }),
      makeWall({ id: 'w2', name: 'Tall', widthIn: 60, heightIn: 96 }),
    ];
    const bytes = await buildDimensionsPdf(walls, [], { w1: [], w2: [] }, 'inches', {
      dimensions: false,
      wallPictures: { w1: TINY_JPEG, w2: TINY_JPEG },
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
    const [wide, tall] = doc.getPages().map((page) => page.getSize());
    expect(wide!.width).toBeGreaterThan(wide!.height);
    expect(tall!.height).toBeGreaterThan(tall!.width);
  });

  it('names posters that have no image, as the editor does', async () => {
    const walls = [makeWall({ id: 'w1', name: 'Wide', widthIn: 140, heightIn: 96 })];
    const placements = { w1: [{ posterId: 'p1', centerXIn: 30, centerYIn: 57 }] };
    const timesNamed = async (poster: Poster, dimensions: boolean) => {
      const bytes = await buildDimensionsPdf(walls, [poster], placements, 'inches', { dimensions, wallPictures: { w1: TINY_JPEG } });
      return (await pageText(bytes)).split(hex('Blade Runner')).length - 1;
    };
    const blank = makePoster({ id: 'p1', name: 'Blade Runner' });
    const pictured = { ...blank, imageKey: 'uploads/u/blade-runner.jpg' };
    for (const dimensions of [true, false]) {
      expect(await timesNamed(blank, dimensions)).toBe((await timesNamed(pictured, dimensions)) + 1);
    }
  });

  it('needs a picture for every wall', async () => {
    const walls = [makeWall({ id: 'w1', name: 'Wide' })];
    await expect(buildDimensionsPdf(walls, [], { w1: [] }, 'inches', { dimensions: false })).rejects.toThrow(/picture/);
  });
});

describe('wallDimensionRows', () => {
  it('measures from the floor to the bottom of the frame', () => {
    const wall = makeWall({ id: 'w1', name: 'North wall' });
    const poster = makePoster({ id: 'p1', name: 'Blade Runner' });
    const rows = wallDimensionRows(wall, [poster], [{ posterId: 'p1', centerXIn: 48, centerYIn: 57 }], 'feet-inches');
    expect(rows[0]).toMatchObject({ name: '#1 Blade Runner', fromFloor: '3\' 2"' });
  });
});

describe('wallDimensionRows rounding', () => {
  it('writes lengths as fractions rounded to the chosen step', () => {
    const wall = makeWall({ id: 'w1', name: 'North wall' });
    const poster = makePoster({ id: 'p1', name: 'Blade Runner', widthIn: 12.4, heightIn: 18.55 });
    const placements = [{ posterId: 'p1', centerXIn: 48, centerYIn: 57.13 }];
    const sixteenths = wallDimensionRows(wall, [poster], placements, 'inches');
    expect(sixteenths[0]).toMatchObject({ sizeLabel: '12 3/8" × 18 9/16"' });
    const quarters = wallDimensionRows(wall, [poster], placements, 'inches', true, 4);
    expect(quarters[0]).toMatchObject({ sizeLabel: '12 1/2" × 18 1/2"' });
  });
});

describe('wrapText', () => {
  it('keeps every word, wrapping long cells onto more lines instead of cutting them', async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    const text = '12.5" (#6 Dead & Company Cincinnati)';
    const lines = wrapText(font, text, 8, 60);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe(text);
    for (const line of lines) expect(font.widthOfTextAtSize(line, 8)).toBeLessThanOrEqual(60);
  });
});

describe('printoutFileName', () => {
  it('slugifies the project name', () => {
    expect(printoutFileName('My Living Room!')).toBe('my-living-room-dimensions.pdf');
  });

  it('marks the color version', () => {
    expect(printoutFileName('Parlor', { color: true, dimensions: true })).toBe('parlor-dimensions-color.pdf');
  });

  it('names a pictures-only printout after the walls', () => {
    expect(printoutFileName('Parlor', { color: true, dimensions: false })).toBe('parlor-walls-color.pdf');
  });

  it('falls back to a default name when nothing alphanumeric remains', () => {
    expect(printoutFileName('***')).toBe('poster-walls-dimensions.pdf');
  });
});
