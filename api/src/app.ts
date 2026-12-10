import { Hono } from 'hono';
import { cors } from 'hono/cors';
import {
  type AuthedEnv,
  cognitoVerifier,
  createAuthMiddleware,
  createOptionalAuthMiddleware,
  type TokenVerifier,
} from './auth.js';
import { type RequestAccountDeletion, requestAccountDeletion } from './account/requestAccountDeletion.js';
import { errorHandler, notFound } from './errors.js';
import { requestBodyLimit } from './requestBodyLimit.js';
import type { ImageStore } from './images/ImageStore.js';
import { s3ImageStore } from './images/s3Store.js';
import type { AccountDb } from './limits/AccountDb.js';
import { defaultAccountDb } from './limits/defaultAccountDb.js';
import { createGuard } from './limits/guard.js';
import { type FetchLike, registerOAuthRoutes } from './mcp/oauth.js';
import { registerMcpRoutes } from './mcp/routes.js';
import { type ImageFetcher, cloudFrontImageFetcher } from './mcp/snapshot.js';
import { type ProjectDb, defaultProjectDb, registerProjectRoutes } from './routes/projects.js';
import { registerAccountRoutes } from './routes/account.js';
import { registerCopyRoutes } from './routes/copy.js';
import { registerImageRoutes } from './routes/images.js';
import { type BrowseDb, defaultBrowseDb, registerBrowseRoutes } from './routes/browse.js';
import { type PosterDb, defaultPosterDb, registerPosterRoutes } from './routes/posters.js';
import { type WallDb, defaultWallDb, registerWallRoutes } from './routes/walls.js';

export interface AppDeps {
  /** Injected by tests; production builds the Cognito verifier lazily. */
  verify?: TokenVerifier;
  /** Injected by tests so routes run without AWS. */
  db?: ProjectDb;
  wallDb?: WallDb;
  posterDb?: PosterDb;
  browseDb?: BrowseDb;
  accountDb?: AccountDb;
  imageStore?: ImageStore;
  oauthFetch?: FetchLike;
  requestAccountDeletion?: RequestAccountDeletion;
  fetchImage?: ImageFetcher;
}

// `AuthedEnv` types `c.get('user')` on routes behind `requireAuth`. `/health`
// is mounted on the same app and stays unauthenticated — `Variables` only
// promises `user` is present, it does not require every route to set it.
export function createApp(deps: AppDeps = {}): Hono<AuthedEnv> {
  const app = new Hono<AuthedEnv>();

  // Tokens are bearer, not cookies, so a permissive reflection is safe here.
  // WEB_ORIGIN pins this to the deployed site in production.
  app.use('*', cors({
    origin: (origin) => process.env.WEB_ORIGIN ?? origin,
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type'],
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
  });

  registerBrowseRoutes(
    app,
    requireAuth,
    optionalAuth,
    deps.browseDb ?? defaultBrowseDb,
    deps.fetchImage ?? ((key) => cloudFrontImageFetcher(process.env.IMAGE_BASE_URL)(key)),
  );
  registerAccountRoutes(app, requireAuth, guard, deps.requestAccountDeletion ?? requestAccountDeletion);
  registerProjectRoutes(app, requireAuth, projectDb, guard);
  const wallDb = deps.wallDb ?? defaultWallDb;
  registerWallRoutes(app, requireAuth, wallDb, guard);
  registerCopyRoutes(app, requireAuth, { projectDb, wallDb, posterDb }, guard);
  registerImageRoutes(app, requireAuth, guard);
  registerPosterRoutes(app, requireAuth, posterDb, guard);

  registerOAuthRoutes(app, deps.oauthFetch);
  registerMcpRoutes(app, verify, (request) => app.fetch(request));

  app.notFound(notFound);
  app.onError(errorHandler);

  return app;
}
