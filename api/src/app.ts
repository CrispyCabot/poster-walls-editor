import { Hono } from 'hono';
import { getConnInfo } from 'hono/aws-lambda';
import { cors } from 'hono/cors';
import {
  type AuthedEnv,
  cognitoVerifier,
  createAuthMiddleware,
  createOptionalAuthMiddleware,
  type TokenVerifier,
} from './auth.js';
import { lookupEmail } from './account/lookupEmail.js';
import { type RequestAccountDeletion, requestAccountDeletion } from './account/requestAccountDeletion.js';
import type { BillingDeps } from './billing/BillingDeps.js';
import { dynamoBillingDb } from './billing/dynamoBillingDb.js';
import { paddleSettings, ssmPaddleSecrets } from './billing/paddleConfig.js';
import { loadProjectContents } from './db/loadProjectContents.js';
import { errorHandler, notFound } from './errors.js';
import type { ExportDeps } from './export/ExportDeps.js';
import type { FeedbackDeps } from './feedback/FeedbackDeps.js';
import { dynamoFeedbackDb } from './feedback/dynamoFeedbackDb.js';
import { readFeedbackSettings } from './feedback/readFeedbackSettings.js';
import { sesFeedbackEmail } from './feedback/sesFeedbackEmail.js';
import { readExportSettings } from './export/readExportSettings.js';
import { requestBodyLimit } from './requestBodyLimit.js';
import type { ImageStore } from './images/ImageStore.js';
import { s3ImageStore } from './images/s3Store.js';
import type { AccountDb } from './limits/AccountDb.js';
import { defaultAccountDb } from './limits/defaultAccountDb.js';
import { createGuard } from './limits/guard.js';
import { registerDiscoveryRoutes } from './mcp/discovery.js';
import { type FetchLike, registerOAuthRoutes } from './mcp/oauth.js';
import { registerMcpRoutes } from './mcp/routes.js';
import { type ImageFetcher, cloudFrontImageFetcher } from './mcp/snapshot.js';
import { type ProjectDb, defaultProjectDb, registerProjectRoutes } from './routes/projects.js';
import { registerAccountRoutes } from './routes/account.js';
import type { AdminDb } from './routes/AdminDb.js';
import { defaultAdminDb, registerAdminRoutes } from './routes/admin.js';
import { registerBillingRoutes } from './routes/billing.js';
import { registerCopyRoutes } from './routes/copy.js';
import { registerExportRoutes } from './routes/export.js';
import { registerFeedbackRoutes } from './routes/feedback.js';
import { registerImageRoutes } from './routes/images.js';
import { type BrowseDb, defaultBrowseDb, registerBrowseRoutes } from './routes/browse.js';
import { type PosterDb, defaultPosterDb, registerPosterRoutes } from './routes/posters.js';
import { defaultWallPhotoDb, registerWallPhotoRoutes } from './routes/wallPhotos.js';
import { type WallDb, defaultWallDb, registerWallRoutes } from './routes/walls.js';
import type { WallPhotoDb } from './wallPhotos/WallPhotoDb.js';

export interface AppDeps {
  /** Injected by tests; production builds the Cognito verifier lazily. */
  verify?: TokenVerifier;
  /** Injected by tests so routes run without AWS. */
  db?: ProjectDb;
  wallDb?: WallDb;
  wallPhotoDb?: WallPhotoDb;
  posterDb?: PosterDb;
  browseDb?: BrowseDb;
  adminDb?: AdminDb;
  accountDb?: AccountDb;
  imageStore?: ImageStore;
  oauthFetch?: FetchLike;
  requestAccountDeletion?: RequestAccountDeletion;
  billing?: Partial<BillingDeps>;
  dataExport?: Partial<ExportDeps>;
  feedback?: Partial<FeedbackDeps>;
  fetchImage?: ImageFetcher;
}

/** Capacitor serves the Android app's bundled SPA from this origin. */
export const ANDROID_APP_ORIGIN = 'https://localhost';

// `AuthedEnv` types `c.get('user')` on routes behind `requireAuth`. `/health`
// is mounted on the same app and stays unauthenticated — `Variables` only
// promises `user` is present, it does not require every route to set it.
export function createApp(deps: AppDeps = {}): Hono<AuthedEnv> {
  const app = new Hono<AuthedEnv>();

  // Tokens are bearer, not cookies, so a permissive reflection is safe here.
  // WEB_ORIGIN pins this to the deployed site, plus the Android app's WebView.
  app.use('*', cors({
    origin: (origin) => (origin === ANDROID_APP_ORIGIN ? origin : (process.env.WEB_ORIGIN ?? origin)),
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type'],
    exposeHeaders: ['Content-Disposition'],
  }));
  app.use('*', requestBodyLimit);

  app.get('/health', (c) => c.json({ status: 'ok' }));

  const verify = deps.verify ?? cognitoVerifier();
  const requireAuth = createAuthMiddleware(verify);
  const optionalAuth = createOptionalAuthMiddleware(verify);

  app.get('/me', requireAuth, (c) => {
    const { sub, username } = c.get('user');
    return c.json({ sub, username });
  });

  // Mounted before the project routes: Hono matches in registration order, so
  // /projects/previews must be declared ahead of /projects/:id or "previews"
  // gets captured as a project id.
  const projectDb = deps.db ?? defaultProjectDb;
  const posterDb = deps.posterDb ?? defaultPosterDb;
  const guard = createGuard({
    projectDb,
    posterDb,
    accountDb: deps.accountDb ?? defaultAccountDb,
    imageStore: deps.imageStore ?? s3ImageStore,
    wallPhotoDb: deps.wallPhotoDb ?? defaultWallPhotoDb,
  });

  registerBrowseRoutes(
    app,
    requireAuth,
    optionalAuth,
    deps.browseDb ?? defaultBrowseDb,
    deps.fetchImage ?? ((key) => cloudFrontImageFetcher(process.env.IMAGE_BASE_URL)(key)),
  );
  const billing: BillingDeps = {
    db: dynamoBillingDb,
    secrets: ssmPaddleSecrets(),
    settings: paddleSettings(),
    fetch,
    now: () => new Date(),
    ...deps.billing,
  };
  registerAccountRoutes(app, requireAuth, guard, deps.requestAccountDeletion ?? requestAccountDeletion, billing);
  registerBillingRoutes(app, requireAuth, billing);
  registerExportRoutes(app, requireAuth, guard, {
    db: { loadProjectContents },
    lookupEmail,
    settings: () => readExportSettings(),
    now: () => new Date(),
    ...deps.dataExport,
  });
  registerFeedbackRoutes(app, optionalAuth, {
    db: dynamoFeedbackDb,
    send: sesFeedbackEmail,
    clientAddress: (c) => String(getConnInfo(c).remote.address),
    settings: () => readFeedbackSettings(),
    now: () => new Date(),
    ...deps.feedback,
  });
  registerProjectRoutes(app, requireAuth, projectDb, guard);
  const wallDb = deps.wallDb ?? defaultWallDb;
  registerWallRoutes(app, requireAuth, wallDb, guard);
  registerWallPhotoRoutes(app, requireAuth, guard);
  registerCopyRoutes(app, requireAuth, { projectDb, wallDb, posterDb }, guard);
  registerImageRoutes(app, requireAuth, guard);
  registerPosterRoutes(app, requireAuth, posterDb, guard);
  registerAdminRoutes(app, requireAuth, deps.adminDb ?? defaultAdminDb);

  registerOAuthRoutes(app, deps.oauthFetch);
  registerDiscoveryRoutes(app);
  registerMcpRoutes(app, verify, (request) => app.fetch(request));

  app.notFound(notFound);
  app.onError(errorHandler);

  return app;
}
