import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleBackButton } from './handleBackButton.js';

const listeners: ((event: { canGoBack: boolean }) => void)[] = [];
const minimizeApp = vi.fn(async () => undefined);
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (_event: string, listener: (event: { canGoBack: boolean }) => void) => {
      listeners.push(listener);
    },
    minimizeApp: () => minimizeApp(),
  },
}));

afterEach(() => vi.restoreAllMocks());

describe("Android's back gesture", () => {
  it('goes back a page while there is one, and leaves the app from the first page', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);
    handleBackButton();
    await Promise.resolve();

    listeners[0]!({ canGoBack: true });
    expect(back).toHaveBeenCalledOnce();
    expect(minimizeApp).not.toHaveBeenCalled();

    listeners[0]!({ canGoBack: false });
    expect(minimizeApp).toHaveBeenCalledOnce();
  });
});
