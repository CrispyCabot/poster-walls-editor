import type { Guide } from './Guide.js';

export const PLAN_A_GALLERY_WALL: Guide = {
  path: '/guides/plan-a-gallery-wall',
  title: 'How to plan a gallery wall',
  summary: 'Measure the wall, pick a layout, lay it out to scale and hang it without extra holes.',
};

export const FRAME_SPACING: Guide = {
  path: '/guides/frame-spacing',
  title: 'How far apart to hang frames',
  summary: 'The usual gaps between frames, above furniture and from the edges of the wall.',
};

export const HANGING_HEIGHT: Guide = {
  path: '/guides/hanging-height',
  title: 'How high to hang pictures',
  summary: 'Eye level, centering a group of frames, and working out where the nail goes.',
};

export const GUIDES: Guide[] = [PLAN_A_GALLERY_WALL, FRAME_SPACING, HANGING_HEIGHT];
