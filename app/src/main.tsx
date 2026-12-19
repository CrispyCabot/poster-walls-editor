import { ConsentBanner } from '@chrisbridewell/analytics';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Navigate, Outlet, RouterProvider, createBrowserRouter } from 'react-router';
import '@chrisbridewell/agent-connect/styles.css';
import '@chrisbridewell/analytics/styles.css';
import '@chrisbridewell/auth/styles.css';
import './styles.css';
import { analyticsBuiltIn, startAnalytics } from './analytics.js';
import { Checkout } from './routes/Checkout.js';
import { isNativeApp } from './platform.js';
import { applyTheme } from './theme/config.js';
import { AuthProvider } from './auth/AuthProvider.js';
import { Masthead } from './components/Masthead.js';
import { loadOfflineStore } from './offline/offlineStore.js';
import { OfflineSwitch } from './offline/OfflineSwitch.js';
import { RequireAuth } from './components/RequireAuth.js';
import { PRIVACY_URL } from './components/legalLinks.js';
import { SiteFooter } from './components/SiteFooter.js';
import { Account } from './routes/Account.js';
import { AndroidApp } from './routes/AndroidApp.js';
import { DeleteAccount } from './routes/DeleteAccount.js';
import { Feedback } from './routes/Feedback.js';
import { Help } from './routes/Help.js';
import { FrameSpacing } from './routes/guides/FrameSpacing.js';
import { Guides } from './routes/guides/Guides.js';
import { HangingHeight } from './routes/guides/HangingHeight.js';
import { PlanGalleryWall } from './routes/guides/PlanGalleryWall.js';
import { FRAME_SPACING, HANGING_HEIGHT, PLAN_A_GALLERY_WALL } from './routes/guides/guideList.js';
import { Home } from './routes/Home.js';
import { OfflineProjects } from './routes/OfflineProjects.js';
import { Pricing } from './routes/Pricing.js';
import { Project } from './routes/Project.js';
import { Projects } from './routes/Projects.js';
import { SignInPage } from './routes/SignInPage.js';

// Sets data-theme on <html>. Change ACTIVE_THEME in theme/config.ts to swap.
applyTheme();
startAnalytics();

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // The token refreshes in the background; a failed request is far more
      // likely to be a real error than something a retry will fix.
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function AppShell() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClient}>
        <Masthead />
        <Outlet />
        <SiteFooter />
        {analyticsBuiltIn && <ConsentBanner appName="Poster Walls" privacyUrl={PRIVACY_URL} />}
      </QueryClientProvider>
    </AuthProvider>
  );
}

// A data router, because the editor's unsaved-changes guard needs useBlocker.
const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { path: '/', element: <OfflineSwitch online={<Home />} offline={<Navigate to="/projects" replace />} /> },
      { path: '/sign-in', element: <SignInPage /> },
      { path: '/delete-account', element: <DeleteAccount /> },
      { path: '/pricing', element: <Pricing /> },
      { path: '/help', element: <Help /> },
      { path: '/feedback', element: <Feedback /> },
      { path: '/guides', element: <Guides /> },
      { path: PLAN_A_GALLERY_WALL.path, element: <PlanGalleryWall /> },
      { path: FRAME_SPACING.path, element: <FrameSpacing /> },
      { path: HANGING_HEIGHT.path, element: <HangingHeight /> },
      { path: '/android', element: isNativeApp ? <Navigate to="/" replace /> : <AndroidApp /> },
      {
        path: '/account',
        element: (
          <RequireAuth>
            <Account />
          </RequireAuth>
        ),
      },
      { path: '/checkout', element: isNativeApp ? <Navigate to="/account" replace /> : <Checkout /> },
      {
        path: '/projects',
        element: (
          <OfflineSwitch
            online={
              <RequireAuth>
                <Projects />
              </RequireAuth>
            }
            offline={<OfflineProjects />}
          />
        ),
      },
      // Not gated: public projects open for signed-out visitors. The page reads
      // isOwner from the API and offers editing only then.
      { path: '/projects/:id', element: <Project /> },
      { path: '*', element: null },
    ],
  },
]);

function render() {
  createRoot(root!).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
}

if (isNativeApp) {
  // React Query assumes it starts online; the app can open with no connection.
  onlineManager.setOnline(navigator.onLine);
  void loadOfflineStore().then(render);
} else {
  render();
}
