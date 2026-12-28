# Poster Walls Editor

Plan a gallery wall before you put holes in it. Enter a wall's real dimensions
and the things already on it (doors, windows, outlets), build a library of
posters with their frame sizes, then drag them around a to-scale view until the
arrangement looks right. The output is a printable sheet telling you exactly
where each nail goes.

Runs on AWS. React frontend, Hono API on Lambda, DynamoDB, Cognito.

## Layout

```
app/               React SPA — in-app Cognito sign-in via @chrisbridewell/auth
  android/         Capacitor shell that bundles the SPA into the Android app
api/               Hono API, runs in one Lambda
infrastructure/    AWS CDK — all cloud resources
packages/
  layout-engine/   geometry and units, zero dependencies
  print/           the dimensions PDF, shared by the app and the connector
  shared/          zod schemas shared by app and api
docs/              design spec and implementation plans
```

## Setup

Needs Node 24+.

```bash
npm install
```

## Running it locally

```bash
aws login          # the local API talks to real AWS
npm run dev:env    # writes .env.local from the deployed dev stack's outputs
npm run dev        # api on :8787, app on :5173
```

Then open http://localhost:5173.

Local development runs against the deployed **dev** environment's real
Cognito pool and DynamoDB table, using your AWS credentials, so auth and
persistence behave as they do when deployed without touching live data. Sign-in
happens inside the app, so it works on localhost with no callback URL; sign in
with a dev account. `STACK_NAME=PosterWalls npm run dev:env` points at
production instead.

Images load from the dev CloudFront distribution, because there is no local
equivalent of the `/i/*` route.

## Everyday commands

Run these from the repo root.

```bash
npm run typecheck    # type-check every workspace
npm test             # run all tests
npm run build        # build every workspace
```

## Environments

| | Production | Dev |
|---|---|---|
| Site | https://poster-editor.chrisbridewell.dev | https://dev.poster-editor.chrisbridewell.dev |
| API | https://api.poster-editor.chrisbridewell.dev | https://api.dev.poster-editor.chrisbridewell.dev |
| Stack | `PosterWalls` | `PosterWallsDev` |
| Sign-in | the shared Cognito pool every app uses | its own pool, `poster-walls-editor-dev-users` |
| GitHub environment | `prd` | `dev` |

Dev has its own table, buckets, CloudFront distribution, API, sign-in pool and
account deletion Lambda. Its records live in production's
`poster-editor.chrisbridewell.dev` hosted zone, so dev needs nothing of its own
at the registrar or in the `chrisbridewell.dev` zone; it follows production's
delegation wherever that is kept. Dev has lower
limits than production (see "Cost and abuse guards"), no alarms, no WAF, no
point-in-time recovery, no analytics, and an `X-Robots-Tag: noindex` header.
Its data and uploads are deleted with its stack.

Pro and admin in dev come from the dev pool's own `pro` and `admin` groups,
assigned in the Cognito console like the shared ones.

## Deploying

Every push to `main` deploys production. To deploy any branch, open Actions,
**Deploy**, Run workflow, pick the branch under "Use workflow from" and the
environment: `dev`, `prd` or `both`. `both` deploys dev first and skips
production if dev fails.
`.github/workflows/deploy.yml` verifies the branch (typecheck, tests, build,
synth) and then calls `.github/workflows/deploy-environment.yml` once per
environment, which deploys the stack, builds the SPA against its outputs and
publishes it.

Dev adds its records to the hosted zone production creates, so production must
have been deployed at least once with this workflow before the first dev
deploy.

Environments are named `dev`, `tst`, `stg` and `prd`; this app has `dev` and
`prd`. Every Paddle secret and variable is set on each GitHub environment,
none at repository level: `dev` holds the Paddle sandbox values and `prd` the
live ones, each with its own API key.

To work with the infrastructure directly, see [infrastructure/README.md](infrastructure/README.md).

## Android app

The Android app (`dev.chrisbridewell.posterwallseditor`, named Poster Walls) is
the same SPA bundled into a Capacitor shell, talking to the deployed API. It
does not sell or advertise Pro; see CLAUDE.md, "Google Play". Two things work
only in the app: picking poster pictures from the phone's photo gallery, and
viewing your own projects offline. Each project you open with a connection is
saved on the phone, and offline the app shows those saved copies read-only.

Every push to `main`, once production has deployed, runs the Deploy workflow's
`android` job against production's API:

- `poster-walls-editor-android`: a debug APK to install by hand. It installs
  over the previous one because every APK is signed with the shared keystore in
  `ANDROID_DEBUG_KEYSTORE`.
- `poster-walls-editor-android-bundle`: the release bundle for Google Play,
  signed with the shared upload key (`ANDROID_UPLOAD_KEYSTORE`, alias `upload`).
  With `PLAY_SERVICE_ACCOUNT_JSON` set, the job releases it to the `PLAY_TRACK`
  track (default `alpha`, closed testing), rolled out automatically.

Download either from the Deploy run under Actions. An install from Play does
not update over an APK from GitHub, so uninstall one before installing the
other. The site and API never wait on this job. CI builds both on every pull
request and push to `main` with placeholder settings.

To build locally (needs Java 21 and the Android SDK), run `npm run dev:env`
once (it writes `app/.env.android.local`, pointed at the dev stack unless
`STACK_NAME=PosterWalls`), then:

```bash
npm run android:apk      # debug APK
npm run android:bundle   # release bundle
npm run android:run      # install on a phone over USB
npm run android:studio   # open Android Studio
```

## AI assistant connector

The API also serves an [MCP](https://modelcontextprotocol.io) server at
`https://api.poster-editor.chrisbridewell.dev/mcp`, so AI assistants can read
and edit your projects, walls and posters. The Help and Account pages show a
panel (`components/AiAssistantPanel.tsx`) with setup steps for Claude, Claude
Duet, ChatGPT, Grok, Grok Bot, Gemini, Claude Code, Gemini CLI, Grok Build and
VS Code. The panel, its steps and the sign-in redirect allow-list come from
`@chrisbridewell/agent-connect` in CrispyCabot/chrisbridewell-infrastructure,
installed from an `agent-connect-v<version>` release in `app` and `api`.

Tools: `list_projects`, `get_project`, `create_project`, `update_project`,
`get_wall_snapshot`, `get_finished_photo`, `get_dimensions_printout`, `add_wall`, `update_wall`, `delete_wall`, `add_poster`, `update_poster`,
`delete_poster`, `place_poster`, `remove_poster_from_wall`,
`browse_public_projects`, `get_plan_usage`. Each calls the REST API in-process as the signed-in
user, so ownership checks and validation match the app. Images and finished
wall photos can only be uploaded in the app.

Agents can find it without setup: the API serves an MCP Server Card at
`/mcp/server-card`, listed in an AI Catalog at `/.well-known/ai-catalog.json`
on both the API and the site. The connector works with an account's projects;
projects made without an account stay on the device until they are moved in.

Sign-in is OAuth through the shared Cognito pool, via a thin facade in
`api/src/mcp/oauth.ts` (Cognito has no dynamic client registration). The
connector has its own public, PKCE-only client, `ClaudeConnectorClient` in
`infrastructure/lib/main-stack.ts`, which only redirects to the API's own
`/oauth/callback`. That route forwards the result to the assistant's redirect
URI, which must be on the package's allow-list. Nothing about it is secret.

## Without an account

Everything works signed out: projects are saved in the browser (IndexedDB), or
on the phone in the Android app, held to the Free plan's limits. Signing in
offers to move them into the account. Any project exports to a JSON file with
its pictures, and Import projects brings files back, onto the device or into an
account. See CLAUDE.md, "Working without an account" and "Project export and
import".

## Plans and limits

Every limit lives in `packages/shared/src/plans.ts` (re-exported by `api/src/limits/plans.ts`, and used on the device for signed-out projects): Free allows 5 projects, 1 wall
per project, 50 posters per project and 5 uploaded images; Pro allows 100, 25,
500 and 1,000. The API enforces them, so the connector gets the same limits.

- Pro comes from membership of a shared Cognito group (`PRO_GROUPS`: `pro`,
  `admin`) or from `plan: "pro"` on the user's `PROFILE` item. Per-user numeric
  overrides go in that item's `limits` map.
- Over the limit, the newest projects and the first walls and posters stay
  editable and the rest turn read-only. Nothing is deleted, and deleting is
  always allowed.
- Uploads go to `incoming/` through a presigned POST with a size cap, then the
  API re-encodes them to WebP (2,400 px max edge) under `i/uploads/<sub>/` and
  deletes the original. Uploads are also capped per hour, and an image's file
  is removed when the last poster using it goes. Uploads that no saved poster
  uses stop counting once the edit that made them ends (see CLAUDE.md,
  "Unsaved uploads").
- Images uploaded before limits existed (`i/<uuid>.<ext>`) are left as they
  are and don't count toward the image limit.
- Each wall keeps one photo of the finished wall (`i/uploads/<sub>/wall-photos/`),
  uploaded and re-encoded the same way. It counts toward uploads per hour but
  not toward the image limit; see CLAUDE.md, "Finished wall photos".
- A wall takes at most 50 obstructions and 500 placements.
- Projects open read-only. Edit keeps changes in the browser with undo
  (Ctrl+Z or the Undo button) until Save changes, Cancel, or Move to new
  project (`POST /projects/:id/copy`, which also copies the uploaded images).
  Leaving with unsaved changes asks first.
- Every Free plan limit note links to `/account`, where Pro is bought.
- The public `/pricing` and `/help` pages (`app/src/routes/Pricing.tsx`,
  `Help.tsx`) repeat these numbers as text, so change them together.

## Cost and abuse guards

Production and dev values are in `infrastructure/lib/environments.ts`. The
numbers below are production's; dev allows 5 requests a second (burst 10), 2
API Lambda copies, 100 read and 50 write units, 1 account deletion at a
time, exports of at most 25 projects and 20 feedback messages a day. The kill
switch covers dev too.

- API Gateway throttles to 50 requests a second (burst 100) across the API.
- The API Lambda has reserved concurrency of 10 (`apiReservedConcurrency`), so
  it never runs more than 10 copies at once. The account kill switch sets it
  to 0 and restores it.
- `GET /account/export` refuses accounts with more than 100 projects
  (`exportMaxProjects`) and exports over 4 MB (`exportMaxBytes`).
- Request bodies over 256 KB get 413 `payload_too_large`
  (`MAX_REQUEST_BODY_BYTES` in `api/src/requestBodyLimit.ts`). A wall's 500
  placements are about 45 KB; a Move to new project copy of a large Pro
  project is the biggest body and can pass the limit; images never pass through the API.
- `POST /feedback` (the footer's Feedback page) takes 5 messages an hour from
  one address (`feedbackHourlyLimit`) and 100 a day in all
  (`feedbackDailyLimit`), and each message is at most 4,000 characters.
- The table and its `GSI1` index are capped at 1,000 read and 500 write
  request units a second (`tableMaxReadRequestUnits` and
  `tableMaxWriteRequestUnits`).
  DynamoDB throttles anything above that instead of billing it.
- `GET /public/projects` caches the public index for a minute per Lambda.
- A WAF web ACL on CloudFront answers 429 to any IP that requests more than
  500 images (`/i/*`) in five minutes. Costs about $6 a month.
- CloudFront uses price class 100. The images bucket is versioned, and old
  versions expire after 7 days.
- Wall snapshots resize each image with sharp to its frame size, fetch each
  image once, and skip images over 10 MB.
- CloudWatch alarms on API errors, 5xx responses and traffic spikes go to the
  `poster-walls-editor-alerts` SNS topic. Subscribe an email to it in the SNS
  console to receive them.

## Reports and takedowns

- Visitors to a public project, signed in or not, get a "Report this project"
  link under it: a `mailto:` to support@chrisbridewell.dev with the subject
  "Report: <project name>", a body holding the project's link, its ID and a
  line for the reason, and a pointer to the copyright policy for copyright
  claims (`components/reportMailto.ts`). Reports are emails; the API stores
  nothing.
- Members of the `admin` Cognito group see an Unpublish button on anyone
  else's public project. It calls `POST /admin/projects/:id/unpublish`, which
  makes the project private (403 for non-admins, 404 for a missing project).
  Nothing is deleted, and the owner can make it public again. There is no MCP
  tool for it.

## Billing (Paddle)

Pro is sold through Paddle Billing at $4 a month or $36 a year. The checkout is
off in an environment until its `PADDLE_CHECKOUT_ENABLED` variable is `true`; details are in
CLAUDE.md and the account setup is in `docs/paddle-setup.md` in
chrisbridewell-app-monetization.

- `/account` links Free users to `/checkout`, and shows subscribers a
  "Manage billing" link to Paddle's customer portal (`POST /billing/portal`).
- `POST /billing/paddle/webhook` verifies Paddle's signature and stores the
  subscription on the user's `PROFILE` item; an active subscription is Pro.
- `/checkout` is the in-app checkout page (Paddle's inline checkout) and
  Paddle's default payment link. Its look is set in Paddle from
  `docs/paddle-checkout-styles.json`.
- Deleting an account cancels its subscription first, or stops if it can't.

These are set on the `dev` and `prd` GitHub environments, never at repository
level, since a repository-level value would fill in for one an environment is
missing.

| Name | Kind | Used for |
| --- | --- | --- |
| `PADDLE_CLIENT_TOKEN` | secret | Paddle.js in the SPA |
| `PADDLE_API_KEY` | secret | customer portal sessions (stored in SSM by the deploy) |
| `PADDLE_WEBHOOK_SECRET` | secret | webhook signatures (stored in SSM by the deploy) |
| `PADDLE_ENVIRONMENT` | variable | `sandbox` on `dev`, `production` (Paddle's name for live) on `prd` |
| `PADDLE_PRO_PRODUCT_ID` | variable | the Pro product; other products are ignored |
| `PADDLE_PRICE_MONTHLY`, `PADDLE_PRICE_YEARLY` | variable | checkout prices |
| `PADDLE_CHECKOUT_ENABLED` | variable | `true` shows the checkout |

## Docs

- [Design spec](docs/superpowers/specs/2026-07-26-poster-walls-editor-design.md) — architecture and the decisions behind it
- [Plans](docs/superpowers/plans/) — implementation plans
- [Analytics](docs/analytics.md) — Google Analytics setup, events and where to look

## Status

Under construction. The foundation — monorepo, AWS infrastructure, and login —
is being built first; the wall editor comes after.

## Data export

The Account page's "Download my data" button saves a JSON file
(`poster-walls-export-YYYY-MM-DD.json`) from `GET /account/export`: the
account (email, Cognito sub, plan, limits, usage, subscription status), every
uploaded image's URL, and every project the user owns with its walls,
obstructions, placements, finished wall photos and posters. Images are links to `/i/...`, not file
contents. Connector tokens get 403. Accounts over `exportMaxProjects` projects
(100 in production, 25 in dev) or exports over `exportMaxBytes` (4 MB, under
Lambda's 6 MB response limit) get 413 `export_too_large` and are handled by
support. Details are in CLAUDE.md.

## Account deletion

Users delete their account at `/account` or, signed out, at `/delete-account`.
`DELETE /account` asks the shared `account-deletion` Lambda to remove the user
everywhere; this app's part is the `poster-walls-editor-account-purge` Lambda,
registered at SSM `/core/account-deletion/purgers/poster-walls-editor`. Details
are in CLAUDE.md.

## Consoles and accounts

Which account owns each console, and the same details for every app, are in [accounts-and-consoles.md](https://github.com/CrispyCabot/chrisbridewell-app-monetization/blob/main/docs/accounts-and-consoles.md) in the private chrisbridewell-app-monetization repo. This app's own:

- **Google Play** (Play developer account): package `dev.chrisbridewell.posterwallseditor`, not created in the Play Console yet. Once it is: [Play Console](https://play.google.com/console), [store listing](https://play.google.com/store/apps/details?id=dev.chrisbridewell.posterwallseditor), [tester opt-in](https://play.google.com/apps/testing/dev.chrisbridewell.posterwallseditor), [testers group](https://groups.google.com/g/chris-bridewell-app-testers). CI releases with the shared Play service account (`PLAY_SERVICE_ACCOUNT_JSON` secret).
- **Google Analytics** (personal Google account): the website's GA4 property, first set up through the [Firebase console](https://console.firebase.google.com), reported in [Google Analytics](https://analytics.google.com) behind a consent banner; see [docs/analytics.md](docs/analytics.md).
- **Domain**: `poster-editor.chrisbridewell.dev` and `api.poster-editor.chrisbridewell.dev`, in the `PosterWalls` stack's Route 53 hosted zone, delegated from the `chrisbridewell.dev` zone by NS records. Dev's `dev.` and `api.dev.` records sit in the same hosted zone. Search Console covers the site through the `chrisbridewell.dev` property ([Search Console](https://search.google.com/search-console?resource_id=sc-domain:chrisbridewell.dev)).
- **Listing and policy drafts**: `docs/play-store/poster-walls-editor.md` in chrisbridewell-app-monetization.
