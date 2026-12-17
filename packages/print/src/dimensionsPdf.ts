import {
  type InchRounding,
  type LabeledRect,
  type LengthMode,
  computeNeighborDistances,
  formatFractionLength,
  outerSize,
  rectFromCenter,
} from '@pwe/layout-engine';
import type { Obstruction, Placement, Poster, Wall } from '@pwe/shared';
import { type PDFFont, type PDFImage, type PDFPage, PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { DimensionsPdfOptions } from './DimensionsPdfOptions.js';
import type { PosterRow } from './PosterRow.js';
import type { PrintChoices } from './PrintChoices.js';

/** US Letter, in points. */
const PAGE = { width: 612, height: 792 };
const MARGIN = 40;
const PICTURE_MARGIN = 18;
const ROW_HEIGHT = 16;
const BLACK = rgb(0, 0, 0);
const GRAY = rgb(0.4, 0.4, 0.4);
const LIGHT_GRAY = rgb(0.85, 0.85, 0.85);
const MID_GRAY = rgb(0.55, 0.55, 0.55);

/** Column widths as fractions of the usable (margin-to-margin) width. */
const COLUMNS = [
  { header: 'Poster', width: 0.2 },
  { header: 'Size', width: 0.11 },
  { header: 'From floor', width: 0.09 },
  { header: 'Left', width: 0.15 },
  { header: 'Right', width: 0.15 },
  { header: 'Top', width: 0.15 },
  { header: 'Bottom', width: 0.15 },
];
const CELL_SIZE = 8;
const CELL_LINE_HEIGHT = 10;
const CELL_PADDING = 6;
const COLUMN_GAP = 6;

type Format = (inches: number) => string;

const formatter =
  (lengthMode: LengthMode, rounding: InchRounding): Format =>
  (inches) =>
    formatFractionLength(inches, lengthMode, rounding);

function obstructionLabel(o: Obstruction): string {
  return o.label.trim() === '' ? o.kind : o.label;
}

function splitToWidth(font: PDFFont, word: string, size: number, maxWidth: number): string[] {
  const pieces: string[] = [];
  let piece = '';
  for (const char of word) {
    if (piece !== '' && font.widthOfTextAtSize(piece + char, size) > maxWidth) {
      pieces.push(piece);
      piece = '';
    }
    piece += char;
  }
  return piece === '' ? pieces : [...pieces, piece];
}

/** Word-wraps text into lines no wider than maxWidth, breaking a word only when it alone is too wide. */
export function wrapText(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter((w) => w !== '')) {
    const candidate = line === '' ? word : `${line} ${word}`;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line !== '') lines.push(line);
    const pieces = splitToWidth(font, word, size, maxWidth);
    line = pieces.pop() ?? '';
    lines.push(...pieces);
  }
  return line === '' ? lines : [...lines, line];
}

interface Fit {
  scale: number;
  originX: number;
  originY: number;
}

/** Largest scale that centers the wall inside the given box. Wall space and
 * PDF page space both put the origin at the bottom-left with Y increasing
 * upward, so — unlike the on-screen SVG canvas — no Y flip is needed here. */
function fitWallToBox(
  wall: { width: number; height: number },
  box: { x: number; y: number; width: number; height: number },
): Fit {
  const scale = Math.min(box.width / wall.width, box.height / wall.height);
  const drawnWidth = wall.width * scale;
  const drawnHeight = wall.height * scale;
  return {
    scale,
    originX: box.x + (box.width - drawnWidth) / 2,
    originY: box.y + (box.height - drawnHeight) / 2,
  };
}

interface RowContext {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  pageSize: { width: number; height: number };
  font: PDFFont;
  boldFont: PDFFont;
  wallName: string;
}

/** Starts a fresh page when the next row would run past the bottom margin. */
function ensureRoom(ctx: RowContext, drawHeader: (ctx: RowContext) => void, rowHeight = ROW_HEIGHT): RowContext {
  if (ctx.y - rowHeight >= MARGIN) return ctx;
  const page = ctx.doc.addPage([ctx.pageSize.width, ctx.pageSize.height]);
  const next: RowContext = { ...ctx, page, y: ctx.pageSize.height - MARGIN };
  next.page.drawText(`${ctx.wallName} (continued)`, {
    x: MARGIN,
    y: next.y,
    size: 12,
    font: ctx.boldFont,
    color: BLACK,
  });
  next.y -= 24;
  drawHeader(next);
  return next;
}

function columnX(usableWidth: number): number[] {
  const xs: number[] = [];
  let x = MARGIN;
  for (const col of COLUMNS) {
    xs.push(x);
    x += col.width * usableWidth;
  }
  return xs;
}

/** Draws the header row and advances past it, so every caller — including
 * ensureRoom's continuation-page path — gets a `y` positioned for the first
 * data row rather than sitting on top of the header text. */
function drawTableHeader(ctx: RowContext, xs: number[]): void {
  COLUMNS.forEach((col, i) => {
    ctx.page.drawText(col.header, { x: xs[i]!, y: ctx.y, size: 9, font: ctx.boldFont, color: BLACK });
  });
  ctx.page.drawLine({
    start: { x: MARGIN, y: ctx.y - 4 },
    end: { x: ctx.pageSize.width - MARGIN, y: ctx.y - 4 },
    thickness: 0.5,
    color: MID_GRAY,
  });
  ctx.y -= ROW_HEIGHT;
}

function measureWall(
  wall: Wall,
  postersById: Map<string, Poster>,
  placements: Placement[],
  format: Format,
  numbered = true,
) {
  const obstructionItems: LabeledRect[] = wall.obstructions.map((o) => ({
    id: `obstruction-${o.id}`,
    label: obstructionLabel(o),
    rect: { x: o.xIn, y: o.yIn, width: o.widthIn, height: o.heightIn },
  }));

  const posterEntries = placements.flatMap((placement) => {
    const poster = postersById.get(placement.posterId);
    if (poster === undefined) return [];
    const outer = outerSize({
      width: poster.widthIn,
      height: poster.heightIn,
      frameWidth: poster.frameWidthIn,
    });
    return [{ poster, placement, rect: rectFromCenter({ x: placement.centerXIn, y: placement.centerYIn }, outer) }];
  });
  const posterItems: LabeledRect[] = posterEntries.map((entry, i) => ({
    id: `poster-${entry.placement.posterId}`,
    label: numbered ? `#${i + 1} ${entry.poster.name}` : entry.poster.name,
    rect: entry.rect,
  }));

  const distances = computeNeighborDistances(
    { width: wall.widthIn, height: wall.heightIn },
    [...posterItems, ...obstructionItems],
  );
  const distanceById = new Map(distances.map((d) => [d.id, d]));

  const rows: PosterRow[] = posterEntries.map((entry, i) => {
    const d = distanceById.get(posterItems[i]!.id)!;
    const edge = (e: { distanceIn: number; refLabel: string | null }) =>
      `${format(e.distanceIn)} ${e.refLabel === null ? '(wall edge)' : `(${e.refLabel})`}`;
    return {
      name: numbered ? `#${i + 1} ${entry.poster.name}` : entry.poster.name,
      sizeLabel: `${format(entry.poster.widthIn)} × ${format(entry.poster.heightIn)}`,
      fromFloor: format(entry.rect.y),
      left: edge(d.left),
      right: edge(d.right),
      top: edge(d.top),
      bottom: edge(d.bottom),
    };
  });

  return { obstructionItems, posterItems, rows };
}

/** The black-and-white diagram: obstructions shaded, posters as boxes numbered to match the table. */
function drawNumberedDiagram(
  page: PDFPage,
  boldFont: PDFFont,
  toPage: (x: number, y: number) => { x: number; y: number },
  scale: number,
  obstructionItems: LabeledRect[],
  posterItems: LabeledRect[],
): void {
  for (const item of obstructionItems) {
    const corner = toPage(item.rect.x, item.rect.y);
    page.drawRectangle({
      x: corner.x,
      y: corner.y,
      width: item.rect.width * scale,
      height: item.rect.height * scale,
      color: LIGHT_GRAY,
      borderColor: MID_GRAY,
      borderWidth: 0.75,
    });
  }

  posterItems.forEach((item, i) => {
    const corner = toPage(item.rect.x, item.rect.y);
    const w = item.rect.width * scale;
    const h = item.rect.height * scale;
    page.drawRectangle({ x: corner.x, y: corner.y, width: w, height: h, color: rgb(1, 1, 1), borderColor: BLACK, borderWidth: 1 });

    const label = String(i + 1);
    const size = 11;
    const textWidth = boldFont.widthOfTextAtSize(label, size);
    page.drawText(label, {
      x: corner.x + w / 2 - textWidth / 2,
      y: corner.y + h / 2 - size / 2.5,
      size,
      font: boldFont,
      color: BLACK,
    });
  });
}

/** Names posters that have no image inside their artwork area, as the editor does. */
function drawBlankPosterNames(
  page: PDFPage,
  font: PDFFont,
  toPage: (x: number, y: number) => { x: number; y: number },
  scale: number,
  postersById: Map<string, Poster>,
  placements: Placement[],
): void {
  for (const placement of placements) {
    const poster = postersById.get(placement.posterId);
    if (poster === undefined || poster.imageKey !== undefined) continue;
    const artWidth = poster.widthIn * scale;
    const artHeight = poster.heightIn * scale;
    const size = Math.max(4, Math.min(12, artWidth / 8));
    const lineHeight = size * 1.15;
    const textWidth = artWidth * (poster.shape === 'rect' ? 0.9 : 0.65);
    const maxLines = Math.max(1, Math.floor((artHeight * (poster.shape === 'rect' ? 0.9 : 0.65)) / lineHeight));
    const lines = wrapText(font, poster.name, size, textWidth).slice(0, maxLines);
    const center = toPage(placement.centerXIn, placement.centerYIn);
    const firstBaseline = center.y + ((lines.length - 1) * lineHeight) / 2 - size / 2.8;
    lines.forEach((line, n) => {
      page.drawText(line, {
        x: center.x - font.widthOfTextAtSize(line, size) / 2,
        y: firstBaseline - n * lineHeight,
        size,
        font,
        color: BLACK,
      });
    });
  }
}

/** Draws one wall's page(s): a to-scale diagram, a poster distance table, and
 * a short obstruction reference list. Returns nothing — mutates the document. */
function drawWallPages(
  doc: PDFDocument,
  font: PDFFont,
  boldFont: PDFFont,
  wall: Wall,
  postersById: Map<string, Poster>,
  placements: Placement[],
  format: Format,
  picture: PDFImage | undefined,
): void {
  const landscape = wall.widthIn > wall.heightIn;
  const pageSize = landscape ? { width: PAGE.height, height: PAGE.width } : { ...PAGE };
  const usableWidth = pageSize.width - MARGIN * 2;

  const page = doc.addPage([pageSize.width, pageSize.height]);
  let y = pageSize.height - MARGIN;

  page.drawText(wall.name, { x: MARGIN, y, size: 16, font: boldFont, color: BLACK });
  y -= 18;
  page.drawText(
    `${format(wall.widthIn)} wide × ${format(wall.heightIn)} tall`,
    { x: MARGIN, y, size: 10, font, color: GRAY },
  );
  y -= 24;

  const diagramHeight = Math.min(280, pageSize.height * 0.4);
  const diagramBox = { x: MARGIN, y: y - diagramHeight, width: usableWidth, height: diagramHeight };
  const fit = fitWallToBox({ width: wall.widthIn, height: wall.heightIn }, diagramBox);
  const toPage = (x: number, yIn: number) => ({
    x: fit.originX + x * fit.scale,
    y: fit.originY + yIn * fit.scale,
  });

  const wallCorner = toPage(0, 0);
  const { obstructionItems, posterItems, rows } = measureWall(
    wall,
    postersById,
    placements,
    format,
    picture === undefined,
  );
  if (picture !== undefined) {
    page.drawImage(picture, {
      x: wallCorner.x,
      y: wallCorner.y,
      width: wall.widthIn * fit.scale,
      height: wall.heightIn * fit.scale,
    });
  }
  page.drawRectangle({
    x: wallCorner.x,
    y: wallCorner.y,
    width: wall.widthIn * fit.scale,
    height: wall.heightIn * fit.scale,
    borderColor: BLACK,
    borderWidth: 1,
  });

  if (picture === undefined) drawNumberedDiagram(page, boldFont, toPage, fit.scale, obstructionItems, posterItems);
  else drawBlankPosterNames(page, font, toPage, fit.scale, postersById, placements);

  y = diagramBox.y - 24;

  const xs = columnX(usableWidth);
  let ctx: RowContext = { doc, page, y, pageSize, font, boldFont, wallName: wall.name };

  if (rows.length === 0) {
    ctx.page.drawText('No posters hung on this wall.', { x: MARGIN, y: ctx.y, size: 10, font, color: GRAY });
    ctx.y -= ROW_HEIGHT;
  } else {
    drawTableHeader(ctx, xs);

    for (const row of rows) {
      const cells = [row.name, row.sizeLabel, row.fromFloor, row.left, row.right, row.top, row.bottom].map((text, i) =>
        wrapText(font, text, CELL_SIZE, COLUMNS[i]!.width * usableWidth - COLUMN_GAP),
      );
      const rowHeight = Math.max(...cells.map((lines) => lines.length)) * CELL_LINE_HEIGHT + CELL_PADDING;
      ctx = ensureRoom(ctx, (c) => drawTableHeader(c, xs), rowHeight);
      cells.forEach((lines, i) => {
        lines.forEach((line, n) => {
          ctx.page.drawText(line, { x: xs[i]!, y: ctx.y - n * CELL_LINE_HEIGHT, size: CELL_SIZE, font, color: BLACK });
        });
      });
      const dividerY = ctx.y - rowHeight + CELL_LINE_HEIGHT;
      ctx.page.drawLine({
        start: { x: MARGIN, y: dividerY },
        end: { x: ctx.pageSize.width - MARGIN, y: dividerY },
        thickness: 0.25,
        color: LIGHT_GRAY,
      });
      ctx.y -= rowHeight;
    }
  }

  if (wall.obstructions.length > 0) {
    ctx.y -= 10;
    if (ctx.y - ROW_HEIGHT < MARGIN) {
      const p = doc.addPage([pageSize.width, pageSize.height]);
      ctx = { ...ctx, page: p, y: pageSize.height - MARGIN };
    }
    ctx.page.drawText('Obstructions', { x: MARGIN, y: ctx.y, size: 11, font: boldFont, color: BLACK });
    ctx.y -= ROW_HEIGHT;
    for (const o of wall.obstructions) {
      ctx = ensureRoom(ctx, () => undefined);
      ctx.page.drawText(
        `${obstructionLabel(o)} — ${format(o.widthIn)} × ${format(o.heightIn)}, ${format(o.xIn)} from the left, ${format(o.yIn)} up from the floor`,
        { x: MARGIN, y: ctx.y, size: 9, font, color: GRAY },
      );
      ctx.y -= ROW_HEIGHT;
    }
  }
}

/** The printout's table rows for one wall, as text. */
export function wallDimensionRows(
  wall: Wall,
  posters: Poster[],
  placements: Placement[],
  lengthMode: LengthMode,
  numbered = true,
  rounding: InchRounding = 16,
): PosterRow[] {
  return measureWall(wall, new Map(posters.map((p) => [p.id, p])), placements, formatter(lengthMode, rounding), numbered).rows;
}

/** One page per wall with only its picture, as large as the page allows. */
function drawPicturePage(
  doc: PDFDocument,
  font: PDFFont,
  wall: Wall,
  picture: PDFImage,
  postersById: Map<string, Poster>,
  placements: Placement[],
): void {
  const landscape = wall.widthIn > wall.heightIn;
  const pageSize = landscape ? { width: PAGE.height, height: PAGE.width } : { ...PAGE };
  const page = doc.addPage([pageSize.width, pageSize.height]);
  const fit = fitWallToBox(
    { width: wall.widthIn, height: wall.heightIn },
    {
      x: PICTURE_MARGIN,
      y: PICTURE_MARGIN,
      width: pageSize.width - PICTURE_MARGIN * 2,
      height: pageSize.height - PICTURE_MARGIN * 2,
    },
  );
  page.drawImage(picture, {
    x: fit.originX,
    y: fit.originY,
    width: wall.widthIn * fit.scale,
    height: wall.heightIn * fit.scale,
  });
  const toPage = (x: number, y: number) => ({ x: fit.originX + x * fit.scale, y: fit.originY + y * fit.scale });
  drawBlankPosterNames(page, font, toPage, fit.scale, postersById, placements);
}

/**
 * Builds a single PDF with one page (or more, if a wall's poster list runs
 * long) per wall: a to-scale diagram plus a table of each poster's height off
 * the floor and its distance to the nearest thing on its left, right, top, and bottom.
 * A wall with a picture in `options.wallPictures` is drawn in color from it, without numbers;
 * posters with no image show their name, as in the editor.
 * With `options.dimensions` false, each wall gets only its picture, filling the page.
 */
export async function buildDimensionsPdf(
  walls: Wall[],
  posters: Poster[],
  placementsByWall: Record<string, Placement[]>,
  lengthMode: LengthMode,
  options: DimensionsPdfOptions = {},
): Promise<Uint8Array> {
  const withDimensions = options.dimensions ?? true;
  const format = formatter(lengthMode, options.rounding ?? 16);
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
  const postersById = new Map(posters.map((p) => [p.id, p]));

  for (const wall of walls) {
    const jpeg = options.wallPictures?.[wall.id];
    const picture = jpeg === undefined ? undefined : await doc.embedJpg(jpeg);
    if (withDimensions) {
      drawWallPages(doc, font, boldFont, wall, postersById, placementsByWall[wall.id] ?? [], format, picture);
    } else {
      if (picture === undefined) throw new Error(`A picture of ${wall.name} is needed to print it without dimensions.`);
      drawPicturePage(doc, font, wall, picture, postersById, placementsByWall[wall.id] ?? []);
    }
  }

  return doc.save();
}

/** Sanitized for use as a filename across OSes. */
export function printoutFileName(
  projectName: string,
  choices: Pick<PrintChoices, 'color' | 'dimensions'> = { color: false, dimensions: true },
): string {
  const slug = projectName
    .trim()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  const kind = choices.dimensions ? 'dimensions' : 'walls';
  return `${slug === '' ? 'poster-walls' : slug}-${kind}${choices.color ? '-color' : ''}.pdf`;
}
