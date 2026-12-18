import { PRO_MONTHLY_USD, PRO_YEARLY_USD } from '../billing/proPrices.js';
import { AndroidApp } from '../routes/AndroidApp.js';
import { FrameSpacing } from '../routes/guides/FrameSpacing.js';
import { Guides } from '../routes/guides/Guides.js';
import { HangingHeight } from '../routes/guides/HangingHeight.js';
import { PlanGalleryWall } from '../routes/guides/PlanGalleryWall.js';
import { FRAME_SPACING, HANGING_HEIGHT, PLAN_A_GALLERY_WALL } from '../routes/guides/guideList.js';
import { Help } from '../routes/Help.js';
import { Pricing } from '../routes/Pricing.js';
import { Welcome } from '../routes/Welcome.js';
import type { Guide } from '../routes/guides/Guide.js';
import type { PublicPage } from './PublicPage.js';

export const APP_NAME = 'Poster Walls Editor';

export const APP_DESCRIPTION =
  "Poster Walls Editor is a free gallery wall planner. Enter a wall's real size, mark its doors, windows and " +
  'outlets, arrange posters and frames to scale, and print a sheet showing where each one hangs.';

function guidePage(guide: Guide, element: PublicPage['element']): PublicPage {
  return { path: guide.path, title: `${guide.title} | ${APP_NAME}`, description: guide.summary, element };
}

export const PUBLIC_PAGES: PublicPage[] = [
  {
    path: '/',
    title: `${APP_NAME}: free gallery wall planner`,
    description: APP_DESCRIPTION,
    element: (
      <div className="page">
        <Welcome />
      </div>
    ),
  },
  {
    path: '/pricing',
    title: `Pricing | ${APP_NAME}`,
    description: `${APP_NAME} is free to use. Pro, $${PRO_MONTHLY_USD} a month or $${PRO_YEARLY_USD} a year, adds more projects, walls, posters and uploaded images.`,
    element: <Pricing />,
  },
  {
    path: '/help',
    title: `Help | ${APP_NAME}`,
    description: `How to use ${APP_NAME}: projects, walls, posters, the printable dimensions sheet, plans, sharing and your data.`,
    element: <Help />,
  },
  {
    path: '/android',
    title: `Android app | ${APP_NAME}`,
    description: `How to install the ${APP_NAME} Android app from Google Play while it is in closed testing.`,
    element: <AndroidApp />,
  },
  {
    path: '/guides',
    title: `Gallery wall guides | ${APP_NAME}`,
    description: 'Guides to planning and hanging a gallery wall: layouts, spacing between frames and hanging height.',
    element: <Guides />,
  },
  guidePage(PLAN_A_GALLERY_WALL, <PlanGalleryWall />),
  guidePage(FRAME_SPACING, <FrameSpacing />),
  guidePage(HANGING_HEIGHT, <HangingHeight />),
];
