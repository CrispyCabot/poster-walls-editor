# Poster Walls Editor

See README.md for layout, commands, plans and the AI assistant connector.

## Environments and deploys

There are two environments, `prd` (`PosterWalls`) and `dev`
(`PosterWallsDev`, https://dev.poster-editor.chrisbridewell.dev), defined in
`infrastructure/lib/environments.ts`; README "Environments" has the details.
Environment names, including GitHub environments, follow `dev`/`tst`/`stg`/`prd`.
Every push to `main` deploys `prd`. The owner also runs the **Deploy**
workflow by hand to deploy any branch to `dev`, `prd` or `both`. A new
hardcoded limit goes in `EnvironmentLimits` with a value for each environment.

## Google Play

The Android app is built for Google Play as `dev.chrisbridewell.posterwallseditor` (app name Poster Walls). Its Play Console entry exists (created 2026-12-17) and closed testing uses the shared testers Google Group; the listing draft is `docs/play-store/poster-walls-editor.md` in CrispyCabot/chrisbridewell-app-monetization. The Deploy workflow's `android` job releases every push to `main` to the `PLAY_TRACK` track (default `alpha`, closed testing) with status `completed` and `changesNotSentForReview: false`, so testers get each merge with no manual rollout. Until the shared Play service account has release access to the entry, that job's release step fails; nothing else waits on the job, so the site and API deploy are unaffected.

Pro is not sold or advertised in the Android app. Google Play requires digital subscriptions sold inside a Play app to use Play Billing, which this app does not have, and forbids pointing users to another way to pay. Pro bought on the website still applies in the app, because the API decides the plan. `isNativeApp` (`app/src/platform.ts`, `Capacitor.isNativePlatform()`) gates every purchase path:

- `paddleCheckoutConfig` returns null, so the Account page shows no Go Pro buttons.
- `UpgradeHint` renders nothing, so Free plan limit notes have no upgrade link.
- The Account page hides Manage billing and the "Pro is coming soon" note.
- `/checkout` redirects to `/account` (in `main.tsx`).
- The footer leaves out Pricing, and the Pricing page leaves out its Price row.

Any new buy button, price, upgrade link or billing link must be hidden with `isNativeApp` too.

The website and app are covered by the shared privacy policy at `https://chrisbridewell.dev/privacy` (`app/src/routes/Privacy.tsx` in CrispyCabot/chrisbridewell-home-website). Code changes can leave the Play Console entry out of date. When a change touches any of the following, update the matching items in the same task:

- Data collected or shared (new fields, uploads, analytics, third-party services), Android permissions, sign-in or account deletion: the Data safety answers and the privacy policy.
- Features, name, icon, look or anything shown in the screenshots: the store listing text, graphics and screenshots.
- Content or who the app is for: the content rating questionnaire and target audience.
- Anything behind sign-in that a Play reviewer must reach: the App access notes for the reviewer test account.
- Paid features or purchases: the Play Billing rule above.

Update the drafts in the monetization repo (`docs/play-store/poster-walls-editor.md`, `docs/play-store/privacy-policy.md`) too. The Play Console is only changed by hand, so end the task by telling the owner exactly which Console page and field to change and the new value, or that nothing in Play needs to change.

Console links and which account owns each console are in the README's "Consoles and accounts" section and in `docs/accounts-and-consoles.md` in CrispyCabot/chrisbridewell-app-monetization. When a console ID, link, owning account or the app's Play status changes, update both. This repo is public, so it names the accounts only as the personal Google account and the Play developer account, never their addresses.

## Android

- `app/android` is a Capacitor 8 project serving the built SPA from
  `https://localhost`. `app/capacitor.config.ts` holds the app ID and name.
  Plugins: `@capacitor/filesystem` (printing and offline copies),
  `@capacitor/share` (printing), `@capacitor/camera` (gallery picker) and
  `@capacitor/app` (back gesture).
- Back gesture: `handleBackButton` (`app/src/native/handleBackButton.ts`,
  called from `main.tsx`) listens for `backButton`. While the WebView has
  history it calls `window.history.back()`, so the router goes back a page
  (and the unsaved-changes guard still asks); on the first page it calls
  `App.minimizeApp()`, as Android does for a root screen. `ScrollRestoration`
  in `main.tsx` puts each page back where it was scrolled on back and forward,
  and scrolls new pages to the top. `BrowseProjects` keeps its search and page
  in the address (`?q=&width=&height=&page=`, replaced rather than pushed), so
  going back from a public wall reopens the same page of walls at the same
  spot.
- Picture picker: in the app, `PosterFields` shows `GalleryImageButton` in place
  of the file input. It opens the Android photo picker through
  `Camera.chooseFromGallery` (`app/src/gallery/chooseGalleryImage.ts`) and turns
  the result into a `File` for the normal upload. Backing out (code
  `OS-PLUG-CAMR-0020`) is not an error. The picker needs no Android permission;
  the plugin's manifest adds only `<queries>` intents. Keep `@capacitor/camera`
  on the same major version as `@capacitor/core`.
- Offline viewing (`app/src/offline/`): each time the owner's own project view
  loads, `OwnedProject` saves it with `saveProjectView`, and the projects page
  saves the list with `saveProjectList`. Copies go under the app's data
  directory in `offline/` (`index.json`, `projects.json`,
  `projects/<id>.json`, `images/<imageKey>`); images are fetched with
  `CapacitorHttp` and pruned once no saved project uses them. `main.tsx` sets
  React Query's `onlineManager` from `navigator.onLine` and awaits
  `loadOfflineStore()` before the first render, so `posterImageUrl`
  (`app/src/images/`) serves saved pictures from the device online and offline.
  While offline, `OfflineSwitch` sends `/` to `/projects`, `/projects` shows
  `OfflineProjects` (saved projects only, no delete, no sign-in needed because
  an expired token cannot refresh offline) and `Project` shows
  `OfflineProject`: the viewer with editing blocked and black-and-white print
  only. Copies belong to one Cognito `sub`: a save for another user wipes them,
  and sign-out, account deletion and project deletion remove them. The website
  never saves or reads copies.
- `scripts/android.mjs` runs `vite build --mode android` (Vite reads
  `app/.env.android.local`, written by `npm run dev:env`, or the same names
  from the environment), `cap sync android`, then Gradle. It needs
  `VITE_API_URL`, `VITE_USER_POOL_ID`, `VITE_USER_POOL_CLIENT_ID` and
  `VITE_IMAGE_BASE_URL`.
- Images: the WebView's origin has no `/i/` route, so the build sets
  `VITE_IMAGE_BASE_URL` to the stack's site URL (`WebUrl`). Images load as
  plain `<img>`/`<image>` tags and need no CORS.
- API: CORS answers `ANDROID_APP_ORIGIN` (`https://localhost`, in
  `api/src/app.ts`) with itself and every other origin with `WEB_ORIGIN`, in
  dev and prd, so local Android builds against dev work too. Uploads post to
  S3, whose CORS already allows any origin.
- Sign-in is `@chrisbridewell/auth`'s in-app SRP, with no redirect or callback
  URL. Links to other hosts (legal pages, assistant setup links) open in the
  system browser, which is Capacitor's default.
- Print: WebViews ignore blob downloads, so in the app the Print window's
  primary button is Save to Downloads, through the app's own `Downloads` plugin
  (`DownloadsPlugin.java`, registered in `MainActivity`, JS in
  `app/src/download/downloads.ts`). On Android 10+ it inserts the file into
  `MediaStore.Downloads`, which needs no permission; before Android 10 it opens
  the system Save dialog instead (backing out is not an error). Android renames
  a taken name ("plan (1).pdf"), so the plugin returns the saved name and the
  window shows it with an Open PDF button (`Downloads.open`, an `ACTION_VIEW`
  intent). The Share button writes the PDF to the cache directory and opens the
  share sheet (`shareBlob`); dismissing the sheet is not an error. On the
  website the primary button is Download PDF, a plain anchor download, which
  mobile browsers save to their downloads too.
- Download my data still goes through `saveBlob`, which opens the share sheet
  in the app.
- Analytics: the Android build gets no Firebase values, so Google Analytics is
  off and the usage-stats toggle is hidden in the app.
- The deploy and CI builds get no Paddle values; `isNativeApp` keeps checkout
  off regardless.
- Signing: `app/android/app/build.gradle` signs debug builds with the keystore
  at `ANDROID_KEYSTORE_PATH` (decoded from the shared `ANDROID_DEBUG_KEYSTORE`
  secret; password `android`, alias `androiddebugkey`) and release builds with
  `ANDROID_UPLOAD_KEYSTORE_PATH` (shared `ANDROID_UPLOAD_KEYSTORE`, alias
  `upload`, password `ANDROID_UPLOAD_KEYSTORE_PASSWORD`; a throwaway key when
  missing, and that bundle is never published). `versionCode` comes from
  `ANDROID_VERSION_CODE`, run number times ten plus run attempt.
  `scripts/verify-apk-signing.sh` and `scripts/verify-aab-signing.sh` fail the
  run when the signer differs.
- Workflows: `ci.yml`'s `android` job builds both with placeholder settings.
  `deploy.yml`'s `android` job runs only for pushes to `main`, after the `prd`
  job succeeds, using the outputs `deploy-environment.yml` exposes (`api_url`,
  `user_pool_id`, `client_id`, `web_url`). It uploads the
  `poster-walls-editor-android` APK and `poster-walls-editor-android-bundle`
  artifacts, then releases with `r0adkll/upload-google-play@v1.1.5`, skipped
  with a warning when `PLAY_SERVICE_ACCOUNT_JSON` is missing.
- The launcher icons, splash screens, Play icon, feature graphic and the website's
  tab icons (`app/public/favicon.ico`, `apple-touch-icon.png`) are drawn by
  `app/android/store-graphics/build.py` (Pillow). Run
  `python3 build.py . ../app/src/main/res ../../public` from that folder to redraw all of them.

## Dimensions printout

- `packages/print` (`@pwe/print`) builds the PDF with pdf-lib, so the app's
  Print window (`PrintDialog`: Color and Dimensions checkboxes, at least one)
  and the `get_dimensions_printout` MCP tool (`color`, `dimensions`) produce
  the same sheet. One page per wall: a diagram, then a table with each poster's size,
  "From floor" (floor to the bottom of the frame) and the gap to the nearest
  poster, obstruction or wall edge on each side. Cells word-wrap and rows grow
  to fit, so nothing is truncated.
- Black and white numbers the posters in the diagram and the table. Color
  (`options.wallPictures`) draws each wall from a JPEG of it with its artwork
  and drops the numbers. A poster with no image gets its name written in its
  artwork area by the PDF (`drawBlankPosterNames`), as the editor shows it,
  because the renderer has no fonts. The JPEG comes from `renderWallPicture` in
  `api/src/mcp/snapshot.ts` (the snapshot renderer, cropped to the wall);
  the app fetches it from `GET /projects/:id/walls/:wallId/picture`, which
  follows the same access rules as `/projects/:id/view`.
- Every length is rounded to the nearest 1/16" by default (`options.rounding`,
  1/16 to a whole inch, chosen in the Print window and the tool's `rounding`)
  and written as a fraction by `formatFractionLength` in the layout engine.
- Color without dimensions (`options.dimensions: false`) prints only each
  wall's picture, one page per wall, scaled to fill the page.
- The renderer needs `@resvg/resvg-wasm` in the Lambda bundle. The CDK
  `afterBundling` hook copies it after `npm install` of sharp, because npm
  prunes packages it did not install; copied first, the wasm file was removed
  and every snapshot and color print failed with a 500.

## Snapping

- `WallCanvas` snaps a dragged poster with `snapCenter` from the layout
  engine. The editor's Snap button sets `snapOptions` (threshold 0 is off).
  Holding Alt (Option on Mac) during a drag skips snapping for that move,
  read from the pointer event's `altKey`. The canvas swallows a lone Alt
  keyup so Windows browsers don't move focus to their menu.
- The hint under the wall shows the Alt key on devices with hover, and the
  Snap button on touch screens (`@media (hover: none)`), which covers the
  Android app.

## Working without an account

Everything works signed out. Projects made without an account live only on
the device, held to the Free plan's limits, until the person signs in and moves
them into an account.

- **Storage** (`app/src/local/`): IndexedDB database `poster-walls-local`,
  stores `projects` (`LocalProject`, keyed by id) and `images` (`{ key, blob }`),
  in the browser and in the Android app's WebView alike. `main.tsx` awaits
  `loadLocalImages()` before the first render, which makes an object URL for
  every stored picture so `posterImageUrl` can return one synchronously.
- **Ids**: local project ids start `local-` (`isLocalProjectId`); picture keys
  start `local/`, and wall photos `local/wall-photos/` (`isLocalImageKey`). The
  hooks in `api/queries.ts` (`useProjectView`, `useProject`, `useProjectAccess`,
  `useDeleteProject`, `useUploadImage`, `useSetWallPhoto`,
  `useRemoveWallPhoto`) branch on the id, so `/projects/:id`, the viewer and the
  editor are the same components for both. `editing/writerFor.ts` gives the
  editor its `ProjectWriter`: `localDraftApi` and friends for a local project,
  the REST routes otherwise. Local queries and mutations use
  `networkMode: 'always'`, so they run while the app is offline.
- **Limits**: `LOCAL_LIMITS` is `PLAN_LIMITS.free` from `@pwe/shared` (the API's
  `plans.ts` re-exports the same object, so the two can't drift). Projects,
  walls per project, posters per project, uploaded images (counted across all
  local projects, wall photos excluded) and upload size are enforced in
  `local/localProjects.ts` with the API's `limit_reached` code and wording.
  `uploadsPerHour` is not applied on the device; it guards server cost.
- **Pictures**: `encodeLocalImage` re-encodes in the browser the way the API
  does (WebP, at most `IMAGE_MAX_EDGE_PX` on the long edge, quality 0.82,
  EXIF rotation via `createImageBitmap`). `releaseLocalImages(keep)` deletes
  pictures no local project uses and `keep` doesn't list; it runs where the API
  runs `releaseUnused`, plus after deletes and wall photo changes. Local
  pictures are shared across local projects, so Move to new project copies none.
- **Color print**: `layoutWall` and `wallSvg` live in `@pwe/print`
  (`wallPicture.ts`), shared with the API's snapshot renderer.
  `print/localWallPicture.ts` draws that SVG, with the pictures inlined as data
  URLs, onto a canvas and crops it to the wall as a JPEG. `printProject` takes a
  `WallPictureSource`, so account projects keep using
  `GET /projects/:id/walls/:wallId/picture`.
- **Not offered locally**: public visibility (the editor hides the toggle) and
  the assistant connector.
- **Pages**: `/projects` is `ProjectsRoute`: offline in the app it shows
  `OfflineProjects` (saved account copies plus local projects), signed out
  `LocalProjects`, signed in `Projects`. The home page's Start planning goes to
  `/projects`, and signed-out visitors see their local walls there too.
  `KeepYourWork` asks for an account on the local projects page and in a local
  project's viewer; its buttons go to `/sign-in?mode=signup&next=/projects`.
  Creating or importing a local project calls `navigator.storage.persist()`.
- **Moving to an account**: signed in, `Projects` shows `DeviceProjects` while
  any local project exists. Move to my account (`useMoveDeviceProjects`) moves
  them oldest first with `importBundleToAccount` and deletes each local copy
  once it is in the account. It stops at the first failure (usually a plan
  limit), which stays on the device with the reason shown. Nothing moves
  without the press, because the account may already be near its limits.
  Sign-out and account deletion leave local projects alone; they belong to the
  device, not an account.

## Project export and import

- **File**: `ProjectFileSchema` (`packages/shared/src/projectFile.ts`), format
  `poster-walls-project` version 1: `exportedAt`, `project` (name, walls,
  posters, `placementsByWall`, `wallPhotos`) and `images`, a map from each
  image key the posters and wall photos use to a base64 data URL. A refine
  checks unique ids, placements and wall photos that name real walls and
  posters, and that every picture is present. Bump the version when the shape
  changes. Files are named `<slug>.poster-walls.json`.
- **Code** (`app/src/transfer/`): `ProjectBundle` (a project with its pictures
  as blobs) is what moves around. `localProjectBundle` and
  `accountProjectBundle` (pictures read from the image host; in the app through
  `CapacitorHttp`, because the WebView's origin differs) build one;
  `writeProjectFile` and `readProjectFile` convert to and from the file.
- **Import**: `ImportProjects` on both projects pages takes several files.
  Signed out, `importLocalBundle` checks the Free limits first and stores the
  pictures under new keys. Signed in, `importBundleToAccount` creates the
  project, uploads each picture through the normal upload routes (passing the
  ones already uploaded as `keep`), saves walls, posters and placements with
  `saveDraft` from an empty draft, then uploads wall photos (saving keeps the
  walls in order, so their new ids match by index). Any failure deletes the
  project it made. Imported projects are always private.
- **Export**: `ExportProject` in the owner's viewer (not offline). The website
  downloads the file; the app saves it to Downloads with the `Downloads`
  plugin and shows the saved name.
- **Limit**: `PROJECT_FILE_MAX_BYTES` (250 MB, `transfer/projectFile.ts`) on
  import, for phone memory. A large Pro project with many pictures makes a big
  file, and importing one into an account also counts against
  `uploadsPerHour`.

## Viewing and edit mode

- An owner's project opens read-only (`ProjectViewer` with `owner` actions:
  Print and Edit; screen view `project_owner_view`). Press Edit to open the
  editor (`ProjectEditor` in `app/src/routes/Project.tsx`). Visitors to a
  public project get the same viewer without the owner actions.
- The viewer's "Posters on this wall" list holds only the posters placed on
  the wall being shown, not the project's whole poster library, and is left
  out for a wall with nothing placed.
- Edit refetches the project view and its version, then works on a local
  `ProjectDraft` (`app/src/editing/`). Nothing reaches the API until the owner
  presses Save changes or Move to new project; Cancel drops the draft.
- With unsaved changes, Cancel and any in-app navigation to another page
  (links, the back button) open `DiscardChangesDialog`, and closing or
  reloading the tab gets the browser's own prompt. `useUnsavedChangesGuard`
  does both with `useBlocker`, which is why `main.tsx` uses a data router
  (`createBrowserRouter`) rather than `BrowserRouter`.
- `useDraftHistory` keeps every state of the draft (200 at most) for undo.
  The Undo button and Ctrl+Z / Cmd+Z (`useUndoShortcut`, ignored while typing
  in a text field) step back one change. Changes passed with the same
  `mergeKey` in a row, like dragging through the wall colour picker, undo as
  one step. A poster drag is one change, made when the drag ends.
- New walls and posters get `draft-<uuid>` ids. `saveDraft` replays the
  difference between the saved state and the draft through the normal REST
  routes, in this order: project name and visibility (with its version),
  removed walls, added walls, changed walls, removed posters, added posters,
  changed posters, each wall's placements, then removed posters whose image
  another poster now uses. Walls go before adds so a Free project can swap its
  one wall. Those late poster removals exist because removing a poster deletes
  its uploaded image when no saved poster uses it.
- Each step updates the returned `saved` state and swaps draft ids for real
  ones, so after a failure the editor keeps both and the next Save does only
  what is left.
- Move to new project calls `POST /projects/:id/copy`
  (`api/src/routes/copy.ts`) with the whole draft and a name. It checks the
  project, wall, poster and image limits and the placement references, makes
  the project, copies each uploaded image the draft uses to the new project
  (images belong to one project), and adds the walls, posters and placements
  under new ids. If anything fails it deletes what it made. The original
  project is not changed.
- Unsaved uploads: an image uploaded during an edit is stored and counted
  against the image limit at once. `releaseUnused` (`api/src/limits/guard.ts`)
  deletes a project's uploads that no saved poster uses and the caller's
  `keep` list doesn't name. It runs on every `upload-url` request, with
  `keep` set to the draft's image keys, and on `POST /projects/:id/images/release`,
  which the editor calls with an empty `keep` after Save, Cancel, Move to new
  project, leaving through the dialog, and when Edit starts (which catches a
  tab closed mid-edit). Two tabs editing the same project at once can
  therefore delete each other's unsaved uploads.
- The copy body is the largest request the app sends. A Pro project near its
  limits with many obstructions can pass the 256 KB body limit and get 413.
- The Android app runs the same web app, so the Undo button is the way to undo
  on touch screens. The edit bar is sticky at the top of the sidebar.
- The assistant connector writes straight to the API and has no edit mode.
  Its changes show in the read-only view and are picked up when Edit is
  pressed; Save overwrites the walls, posters and placements it touched.

## Finished wall photos

Once a wall is hung, the owner can keep one photo of the real wall under its
plan. It lives outside the edit-mode draft: it is saved the moment it is
uploaded or removed.

- **Storage**: item `PROJECT#<id>` / `WALL_PHOTO#<wallId>` (`api/src/db/wallPhotos.ts`,
  `WallPhotoRecord`: `wallId`, `imageKey`, `bytes`, `uploadedAt`), separate from
  the `WALL#` item because `updateWall` replaces the whole wall item. The file
  is `i/uploads/<sub>/wall-photos/<uploadId>.webp` (`wallPhotoImageKey`), which
  `ownedImageId` does not accept, so no poster can point at it.
- **Routes** (`api/src/routes/wallPhotos.ts`):
  `POST /projects/:id/walls/:wallId/photo/upload-url` (`{ contentType }`) signs
  an upload to `incoming/` like poster images, and
  `PUT /projects/:id/walls/:wallId/photo` (`{ uploadId }`) re-encodes it with
  the same `storeUpload` (2,400 px WebP, EXIF rotation), stores the record and
  deletes the previous photo's file. Both need an editable project and wall
  (404 for a wall not in the project, 403 `read_only` for a read-only one).
  `DELETE /projects/:id/walls/:wallId/photo` works on read-only projects too,
  like every delete, and 404s when there is no photo.
- **Limits**: a photo counts toward `uploadsPerHour` and is capped at the plan's
  `uploadBytes`, but not toward `images`. One per wall, so at most
  `projects` x `wallsPerProject` per account.
- **Cleanup**: `DELETE` of a wall calls `guard.releaseWallPhoto`. `DELETE` of a
  project lists the photos before the partition is deleted and passes them to
  `releaseProjectImages`. The account purge already removes the item with the
  partition and the file with the `i/uploads/<sub>/` prefix. Move to new
  project does not copy the photo, because it shows the original wall.
- **Reading**: `GET /projects/:id/view` returns `wallPhotos` (wall id to
  `{ imageKey, uploadedAt }`), so visitors to a public project see them too.
  The export puts `finishedPhoto` (`url`, `bytes`, `uploadedAt`) on each wall
  (`exportVersion` 2).
- **UI**: `FinishedWallPhoto` sits under the wall in `ProjectViewer`, for the
  wall being shown. Visitors see it only when there is a photo. The owner, when
  `editBlockedReason` is unset, gets `WallPhotoControls`: Add a photo / Replace
  photo (a file input, or `GalleryImageButton` in the Android app) and Remove
  photo with an inline confirm, through `useSetWallPhoto` and
  `useRemoveWallPhoto`. Events: `wall_photo_added`, `wall_photo_removed`.
- **Offline**: `saveProjectView` saves wall photo files with the poster images.
  Copies saved by app versions before this feature have no `wallPhotos`;
  `loadSavedProjectView` fills in an empty one.
- **Connector**: `get_project` gives each wall `finishedPhoto` (`{ uploadedAt }`
  or null), and `get_finished_photo` returns the photo as a JPEG at most
  1,600 px on its long side. Photos are added only in the app.

## Reports and admin unpublish

Public projects can republish uploaded artwork, so the app has a takedown path.
Copyright notices go to support@chrisbridewell.dev with the subject "Copyright
notice", as the shared copyright policy (`COPYRIGHT_URL`) says.

- **Report link**: `ReportProjectLink` sits at the bottom of `ProjectViewer`
  for visitors (no `owner` actions) while the project is public, so it works
  signed out. Its `mailto:` comes from `reportMailto` in
  `app/src/components/reportMailto.ts`: to `SUPPORT_EMAIL`, subject
  "Report: <name>", body with the name, `<origin>/projects/<id>`, the project
  ID (the origin is wrong inside a wrapped Android app, the ID is not), a blank
  reason line and the copyright policy link. Lines are CRLF-joined and
  everything goes through `encodeURIComponent`. A second link opens the
  copyright policy. Browse cards have no report link; the viewer is one click
  away. There is no report endpoint, so nothing is stored and no limit applies.
- **Route**: `POST /admin/projects/:id/unpublish` in `api/src/routes/admin.ts`.
  `isAdmin` (`api/src/admin/isAdmin.ts`) checks the access token's
  `cognito:groups` for `ADMIN_GROUP` (`admin`, in `api/src/limits/plans.ts`
  beside `PRO_GROUPS`); others get 403 `forbidden`. `findProject`
  (`api/src/db/projects.ts`) reads `META` with no ownership check and 404s
  when it is missing. A public project is then passed to `renameProject` with
  its own owner, name and version and visibility `private`, the same write as
  the owner's visibility change, which removes `GSI1PK`/`GSI1SK` and so takes it
  out of the browse index. A lost version race gives 409 `version_conflict`.
  An already private project gets 204 with no write. Success is 204.
- **Browse cache**: the route calls `forgetPublicIndex` (`api/src/db/previews.ts`),
  which drops the handling Lambda instance's one-minute copy of the public
  index. Other instances can list the project for up to a minute, but
  `GET /projects/:id/view` reads live, so visitors get 404 at once.
- **Button**: `GET /projects/:id/view` adds `canUnpublish`, true when the
  caller is in `admin` and does not own the project. `ProjectViewer` then
  shows `UnpublishProject` (Unpublish button, `UnpublishDialog` to confirm in
  the `DiscardChangesDialog` style). On success `useUnpublishProject` marks the
  cached view private instead of refetching it (a refetch now 404s for anyone
  but the owner) and the viewer says the project was unpublished.
- **Limits of this version**: the owner can make the project public again
  from the editor; there is no lock or disabled flag. The connector has no
  tool for unpublishing, and `summarizeView` in the MCP server does not pass
  `canUnpublish` on.
- Admin in dev is the dev pool's own `admin` group.

## Pricing, help and legal links

- `/pricing` and `/help` are public pages. Their first drafts are in
  CrispyCabot/chrisbridewell-app-monetization `docs/site-pages/`; the published
  pages are now the source of truth. Both state the plan limits as text, so a
  change to `packages/shared/src/plans.ts` must update them too, and `llms.txt`
  (`app/src/seo/siteFiles.ts`).
- Every note that says a Free plan limit was reached (walls, posters, uploaded
  images, projects, read-only projects, and API `limit_reached` errors) ends
  with `UpgradeHint`, a link to `/account` (nothing in the Android app). That page shows the Paddle checkout
  when `paddleCheckoutConfig` is set, and otherwise says Pro is coming soon
  with a link to `/pricing`.
- The pricing page and help page follow `paddleCheckoutConfig` like `/account`:
  with checkout on, Pricing shows Go Pro buttons to `/checkout?plan=monthly|yearly`
  and Help shows its Billing section (upgrade, Manage billing, paddle.net,
  refunds, Paddle as Merchant of Record); with it off, Pricing tags Pro "Coming
  soon" and Help has no Billing section. Prices are written out as text in
  Pricing, Help and `GoPro`, so a price change updates all three, both
  Paddle accounts and `billing/proPrices.ts` (llms.txt and the JSON-LD).
- Google Analytics runs behind the shared consent banner from
  `@chrisbridewell/analytics`; see `docs/analytics.md`. The footer's Cookie
  settings link reopens it. A change to what is collected updates the privacy
  policy.
- `/android` (website only; the app redirects it to `/`) gives the three closed
  testing steps: join the testers group, opt in, install. Its links are in
  `components/androidAppLinks.ts`, and the footer links it on the website.
- `SiteFooter` links Pricing, Guides, Help and the shared Terms, Refunds, Privacy and
  Copyright pages on chrisbridewell.dev (`components/legalLinks.ts`) on every
  route. The sign-in and sign-up screen links Terms and Privacy. Paddle's
  domain review needs these links.

## Feedback

The footer's Feedback link opens `/feedback` (`app/src/routes/Feedback.tsx`), which asks for the sender's email and a message (`FeedbackRequestSchema`, at most `FEEDBACK_MESSAGE_MAX` characters) and posts `POST /feedback`, signed in or not.

- `api/src/routes/feedback.ts` emails it with SES (`sesFeedbackEmail`) from `feedback@chrisbridewell.dev` to `support@chrisbridewell.dev`, with the sender's email as Reply-To and their account id when signed in. chrisbridewell-infrastructure verifies chrisbridewell.dev in SES and forwards support@ to the owner's inbox, so the inbox address never appears here. The Lambda may only send from that one address (`FEEDBACK_*` constants in `infrastructure/lib/main-stack.ts`).
- Rate limits: a client address may send `feedbackHourlyLimit` messages an hour (5 in both environments) and the app `feedbackDailyLimit` a day (prd 100, dev 20), from `EnvironmentLimits`. Each message records a `FEEDBACK#<sha256 of the address>` entry and a `FEEDBACK#ALL` entry, both expiring after a day; the address itself is never stored. In Lambda the address comes from API Gateway's request context (`clientAddress` in `FeedbackDeps`); tests inject their own.

## Search and AI discoverability

- `app/src/seo/publicPages.tsx` lists the public pages (`/`, `/pricing`,
  `/help`, `/android`, `/guides` and the guides in
  `routes/guides/guideList.ts`) with their titles and descriptions. A new
  public page goes there and in `main.tsx`.
- `npm run build` in `app` builds the SPA, then an SSR build of
  `src/prerender/entry.tsx` into `dist-prerender/`, then
  `scripts/prerender.mjs` writes `dist/_pages/<path>.html` for each public
  page (the SPA's `index.html` with the page's HTML in `#root`, its title,
  description, canonical and Open Graph tags, and the `SoftwareApplication`
  JSON-LD on `/`) plus `robots.txt`, `sitemap.xml` and `llms.txt`
  (`seo/siteFiles.ts`). It needs `VITE_SITE_URL` (the deploy passes the
  stack's `WebUrl`) and `VITE_API_URL`. `createRoot` replaces the
  prerendered HTML when the SPA starts.
- The SSR build swaps `@chrisbridewell/analytics` for
  `src/prerender/analyticsStub.tsx` (`vite.config.ts`), because the package
  reads `window` on import. Anything a public page renders must not touch
  `window` while rendering.
- The CloudFront Function `<prefix>-prerendered-paths` (`web.ts`,
  `PRERENDERED_PATHS_CODE`) rewrites `/` to `/_pages/index.html` and any path
  without a dot to `/_pages<path>.html`. A path with no prerendered file gets
  S3's 403, which the error response turns into the plain `index.html`, so
  signed-in routes and project links never flash a public page.
- `robots.txt` lets every crawler in, naming the AI ones (GPTBot,
  OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, Claude-User,
  PerplexityBot, Google-Extended), keeps them out of `/account`, `/checkout`,
  `/delete-account` and `/sign-in`, and points at the sitemap. Dev serves the
  same files but its `X-Robots-Tag: noindex` header keeps it out of indexes.
- MCP discovery: the API serves an MCP Server Card (SEP-2127) at
  `GET /mcp/server-card` (`application/mcp-server-card+json`, CORS `*`) and an
  AI Catalog listing it at `/.well-known/ai-catalog.json`
  (`api/src/mcp/discovery.ts`); the prerender writes the same catalog to the
  site's `/.well-known/ai-catalog.json`, which S3 serves as is. `llms.txt`
  names both. The MCP server's instructions say that signed-out projects stay
  on the device until they are moved into an account.
- The sitemap is `https://poster-editor.chrisbridewell.dev/sitemap.xml`,
  submitted by hand in Google Search Console and Bing Webmaster Tools.

## Data export

People have a right to a copy of their data; this is the self-service copy.

- **Route**: `GET /account/export` in `api/src/routes/export.ts`, bearer auth
  like every route. Tokens issued to the MCP connector client get 403
  (`isConnectorToken`, shared with `DELETE /account`), and there is no MCP tool.
- **Read path**: mirrors `purgeAccount`. Projects come from the `USER#<sub>`
  index (`listProjects`); each one's whole `PROJECT#<id>` partition is read in
  one paginated query (`loadProjectContents`, `api/src/db/loadProjectContents.ts`)
  and skipped unless `META.ownerId` is the caller. Projects are read one at a
  time, newest first, so a big export doesn't spike the table's read cap.
- **Email**: Cognito `GetUser` with the caller's own access token
  (`api/src/account/lookupEmail.ts`), so the API needs no IAM access to the
  pool. A token without the `aws.cognito.signin.user.admin` scope (sessions
  carried over from the old hosted UI) gets 401 `sign_in_again`.
- **Document** (`AccountExport`, `exportVersion` 2, compact JSON):
  `exportVersion`, `generatedAt`, `account` (`sub`, `email`, `plan`, `limits`,
  `usage` with `projects` and `uploadedImages`, `billing` as `BillingSummary`
  or null), `uploadedImages` (id, URL, project id, bytes, `uploadedAt`) and
  `projects` (id, name, visibility, created and updated times, `walls` with
  their obstructions, `placements` and `finishedPhoto` when there is one, and
  `posters` with `imageUrl` in place of `imageKey`). Paddle subscription and customer ids are left out: the
  customer portal and Paddle's receipts already show them. Internal fields
  (`ownerId`, `version`, `UPLOAD#` rate-limit entries) are left out too.
  Bump `EXPORT_VERSION` when the shape changes.
- **Images**: URLs are `IMAGE_BASE_URL` + `/i/<key>` (CloudFront), never bytes.
- **Limits**: `exportMaxProjects` (prd 100, dev 25) and `exportMaxBytes` (4 MB)
  in `EnvironmentLimits`, passed to the API as `EXPORT_MAX_PROJECTS` and
  `EXPORT_MAX_BYTES` (and to `.env.local` through the `ExportMaxProjects` and
  `ExportMaxBytes` stack outputs). Over either, 413 `export_too_large` asks the
  user to email support. The byte cap stays under Lambda's 6 MB response
  payload limit, which counts the body after JSON escaping. A Pro project near
  its wall and placement limits is about 1.4 MB, so the byte cap is the one
  large accounts hit.
- **Response**: `Content-Disposition: attachment; filename="poster-walls-export-YYYY-MM-DD.json"`
  (UTC date). CORS exposes `Content-Disposition` so the SPA can read the name.
- **UI**: `DownloadMyData` (`app/src/components/DownloadMyData.tsx`) on
  `/account` fetches through `app/src/api/fetchAccountExport.ts` and saves with
  `app/src/download/saveBlob.ts` (object URL and anchor). An Android WebView
  ignores blob downloads, so in the app `saveBlob` opens the share sheet
  instead.

## Account deletion

Every app on the shared Cognito pool deletes accounts the same way (see
`infrastructure/README.md`, "Account deletion", in chrisbridewell-infrastructure).
Dev has its own pool, which the shared Lambda does not know; see "Dev" below.

- **Route**: `DELETE /account` (the API has no version prefix) in
  `api/src/routes/account.ts`. It verifies the bearer token like every other
  route, then synchronously invokes the shared `account-deletion` Lambda
  (`ACCOUNT_DELETION_FUNCTION`) with `{ sub, requestedBy: "poster-walls-editor" }`
  through `api/src/account/requestAccountDeletion.ts`. `{ deleted: true }` gives
  204; anything else, including an invoke error, gives 503 `deletion_failed`.
  Tokens issued to the MCP connector client (`MCP_CLIENT_ID`) get 403, and
  there is no MCP tool for it.
- **Purge Lambda**: `poster-walls-editor-account-purge`
  (`infrastructure/lib/constructs/account-purge.ts`, handler
  `api/src/accountPurge.ts`, logic in `api/src/account/purgeAccount.ts`).
  Input `{ sub, email }`; returns `{ projects, items, objects }` counts and
  throws on any failure. 20 s timeout, reserved concurrency
  `accountPurgeReservedConcurrency` (2), log group
  `/aws/lambda/poster-walls-editor-account-purge`.
- **Registration**: SSM `StringParameter`
  `/core/account-deletion/purgers/poster-walls-editor` holds the purge
  function's name. The API role may invoke only
  `arn:aws:lambda:<region>:<account>:function:account-deletion`.
- **Dev**: `ACCOUNT_DELETION_FUNCTION` is `poster-walls-editor-dev-account-deletion`
  (handler `api/src/devAccountDeletion.ts`, the same construct with
  `ownUserPool` set). It runs `purgeAccount`, then `AdminDeleteUser` on the dev
  pool with the sub as the username, and returns the shared Lambda's result
  shape. Nothing is registered under `/core/account-deletion/purgers/`.

### What the purge removes

1. Each project listed under `USER#<sub>` whose `META.ownerId` is the user:
   every item in `PROJECT#<id>` (walls, posters, layouts, wall photos), with `META` deleted
   last so a failed run can be resumed. Public projects go the same way, which
   also removes them from the `GSI1` browse index.
2. Images: every version and delete marker under `i/uploads/<sub>/` and
   `incoming/<sub>/`, plus pre-limits images (`i/<uuid>.<ext>`) that the user's
   posters point at. Versions are removed too, so nothing waits out the
   bucket's 7-day undo window. CloudFront may serve a cached copy until it
   expires at the edge.
3. Everything left in `USER#<sub>`: `PROFILE` (plan and limit overrides),
   project index entries, `IMAGE#` records and `UPLOAD#` rate-limit entries.

The Claude connector stores nothing per user (OAuth is proxied to Cognito), and
there are no push tokens. Every step reads current state, so running it twice,
or for a user with no data, is safe.

### Shared data

Projects have a single owner and no members or collaborators, so nothing is
shared with other accounts: everything the user owns is deleted, and no other
user's data is touched. Public projects are published content and are deleted
with the account. The unused `SHARE#<token>` key shape has no items.

### UI

- `/account` (behind sign-in, linked from the masthead) shows the plan and a
  danger-zone `DeleteAccountPanel` at the bottom.
- `/delete-account` works signed out: `DeleteAccountPage` inside
  `CognitoAuthProvider`, outside `RequireAuth`. CloudFront's 403/404 to
  `index.html` fallback serves it.
- Both call `app/src/api/deleteAccount.ts` with the session's access token and
  clear the React Query cache on success. `AccountDataSummary` lists what is
  deleted.

## Billing (Paddle)

Paddle Billing is the merchant of record. Code is in `api/src/billing/`,
`api/src/routes/billing.ts` and `app/src/billing/`.

- **Entitlement**: `resolveAccount` gives Pro for a shared Cognito group
  (`pro`, `admin`), a `billing` record whose status is `active`, `trialing` or
  `past_due` (`grantsPro`), or `plan: "pro"` on `PROFILE`. The webhook only
  writes `billing`, never `plan`, so groups and manual overrides survive a
  cancellation.
- **Webhook**: `POST /billing/paddle/webhook`, no bearer token. Checks
  `Paddle-Signature` (HMAC-SHA256 of `ts:body`, any `h1` while a secret
  rotates, at most 5 minutes old) and answers 401 on failure, 404 while no
  secret is configured. Handles every `subscription.*` event from its full
  subscription entity; other events get 200 `{ handled: false }`. The user
  comes from `custom_data.userId`, which the checkout transaction carries
  and Paddle copies onto the subscription. Events for other products (not
  `PADDLE_PRO_PRODUCT_ID`) are ignored, because one Paddle account can sell
  several apps.
- **Ordering**: `nextBilling` drops events older than the stored one for the
  same subscription, and never lets another subscription's end demote a live
  one. Writes are conditional on the record read (`dynamoBillingDb`); after
  two lost races the webhook answers 409 and Paddle retries.
- **Checkout transaction**: `POST /billing/checkout` with `{ priceId }` (one
  of `PADDLE_PRICE_MONTHLY` and `PADDLE_PRICE_YEARLY`, else 400
  `unknown_price`) creates a draft transaction with `custom_data.userId` and
  `checkout.url` set to this app's `/checkout` (`createCheckoutTransaction`),
  so Paddle's links for it open here rather than at the account's default
  payment link, which other apps share. The API keys need `transaction.write`.
- **Portal**: `POST /billing/portal` creates a customer portal session with
  the API key and returns `urls.general.overview`; never stored.
- **Secrets**: `PADDLE_API_KEY` and `PADDLE_WEBHOOK_SECRET` GitHub secrets are
  written by `deploy-environment.yml` to SSM SecureStrings
  `/poster-walls-editor/paddle/*` (dev: `/poster-walls-editor-dev/paddle/*`)
  (only when they differ), so they stay out of the CloudFormation template.
  The Lambda reads them with `ssm:GetParameters` and caches them for 5 minutes
  (`SECRETS_CACHE_MS`). `PADDLE_ENVIRONMENT`, `PADDLE_PRO_PRODUCT_ID` and both
  price IDs reach the Lambda as environment variables at `cdk deploy`.
- **SPA**: `paddleCheckoutConfig` returns null unless `VITE_PADDLE_CHECKOUT` is
  `true` and the client token and both price IDs are set. `/account` shows Free
  users "Go Pro" buttons to `/checkout?plan=monthly|yearly` and "Manage
  billing" to anyone with a `billing` record.
- **Checkout page**: `/checkout` uses Paddle's inline, one-page checkout.
  `loadPaddle` passes `INLINE_CHECKOUT_SETTINGS` to `Paddle.Initialize`, so
  the frame renders into the `.checkout__frame` div, in dark mode for the
  `metal` theme and light for `minimal`. Signed-in Free users get the plan
  toggle (each plan opens its own transaction) and `ProCheckout`; with `_ptxn` in
  the URL (Paddle's emailed links, no sign-in) Paddle.js opens that transaction
  into the same frame by itself (`PaymentLinkCheckout`). Paddle requires an
  inline checkout to show the product, subtotal, tax, total and renewal terms
  beside the frame: `CheckoutSummary` renders them from the checkout events
  (`useCheckoutEvents`), which change as tax is worked out from the country.
  The frame needs at least 312px, so it has no card padding on phones.
- **Checkout styling**: colours, fonts, radii and sizes inside the frame live
  in the Paddle account (Checkout settings, Styling), one style per account,
  so sandbox and live are set separately. `docs/paddle-checkout-styles.json`
  holds the values matched to `theme/themes.css` (dark = `metal`, light =
  `minimal`), in the body format of `PATCH /checkout-styles`, which needs an
  API key with `checkout_settings.write`. Paddle's footer and the button
  focus ring can't be styled, and only Paddle's listed font stacks are
  allowed. Keep the file in step with a theme change.
- **Environments**: every Paddle secret and variable lives on the GitHub `dev`
  and `prd` environments, none at repository level, so each has its own API
  key. `dev` holds the sandbox account's values and `prd` the live account's.
  The sandbox notification destination points at dev's API and the live one
  at prd's.
- **Local testing**: add the `VITE_PADDLE_*` values to `.env.local` and run
  `npm run dev` with a sandbox token. Webhooks still go to the deployed dev API,
  so the sandbox webhook secret must be deployed to dev first.
- **Account deletion**: `DELETE /account` first cancels a subscription that is
  not already `canceled`, effective immediately, through Paddle's API
  (`cancelSubscription`). If that fails, or no API key is configured, the
  deletion stops with 503 `deletion_failed` so nobody is charged for a deleted
  account.
