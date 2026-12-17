import { ACTIVE_THEME, type ThemeName } from '../theme/config.js';
import type { PaddleCheckoutSettings } from './PaddleCheckoutSettings.js';

export const CHECKOUT_FRAME_CLASS = 'checkout__frame';

const PADDLE_MODE: Record<ThemeName, 'light' | 'dark'> = { metal: 'dark', minimal: 'light' };

/** Set at Initialize, so the checkout Paddle.js opens by itself for `_ptxn` links renders inline too. */
export const INLINE_CHECKOUT_SETTINGS: PaddleCheckoutSettings = {
  displayMode: 'inline',
  variant: 'one-page',
  frameTarget: CHECKOUT_FRAME_CLASS,
  frameInitialHeight: '450',
  frameStyle: 'width: 100%; min-width: 312px; background-color: transparent; border: none;',
  theme: PADDLE_MODE[ACTIVE_THEME],
};
