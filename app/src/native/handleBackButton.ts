import { App } from '@capacitor/app';

/** Android's back gesture steps back through the app's pages, and leaves the app only from the first one. */
export function handleBackButton(): void {
  void App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) window.history.back();
    else void App.minimizeApp();
  });
}
