# Analytics

The site reports to Google Analytics (GA4) through the shared
`@chrisbridewell/analytics` package from CrispyCabot/chrisbridewell-infrastructure,
wrapped by one module: `app/src/analytics.ts`. Event names and their params are
typed in `app/src/AnalyticsEvents.ts`.

Nothing loads and no cookie is set until a visitor presses **Accept** on the
consent banner (`ConsentBanner` in `main.tsx`). Their choice is kept in
`localStorage`. **Cookie settings** in the footer (`ConsentSettingsButton` in
`SiteFooter`) reopens the banner, and declining deletes the `_ga` cookies. The
package's README describes the consent handling in full.

Nothing personal is sent: no user id, email, project or poster names, images
or ids. Project pages are logged under fixed names (`/project_editor`,
`/project_viewer`), never their real URL. Ad storage, ad personalization and
Google signals are off. Cookies are host-only, so they stay on
`poster-editor.chrisbridewell.dev`.

Analytics is off unless the build has a measurement ID, so local dev
(`npm run dev:env`), dev deploys, the Android app and forks send nothing and
show no banner.

## One-time setup

1. **Measurement ID.** The GA4 property's web data stream (created through
   Firebase originally; the personal Google account) has a measurement ID
   `G-...`. The deploy reads it from the `GA_MEASUREMENT_ID` Actions variable,
   and falls back to the older `FIREBASE_MEASUREMENT_ID` variable or secret.
   The other `FIREBASE_*` values are no longer used and can be deleted.
2. **In Google Analytics** ([analytics.google.com](https://analytics.google.com)):
   - **Admin → Data streams →** the web stream **→ Enhanced measurement →
     Page views → Show advanced settings**: turn off **Page changes based on
     browser history events**. The app logs its own page views, so leaving it
     on double-counts them and leaks real project URLs.
   - **Admin → Custom definitions → Create custom dimension** (event scope)
     for `poster_shape`, `has_image`, `obstruction_kind`, `length_mode`,
     `visibility` and `outcome`, so they show up in reports.

## Where to look

- **Realtime** (GA → Reports → Realtime): the last 30 minutes. Best first
  check after a deploy.
- **Pages and screens** (GA → Reports → Engagement): which pages get used.
  Set the table's dimension to **Page title and screen name**.
- **Events** (GA → Reports → Engagement → Events): counts for each event
  below. Click one to break it down by its params.
- **Explore** (GA → Explore): build your own tables, e.g. a funnel from
  `project_created` to `wall_added` to `poster_placed` to `dimensions_printed`.

Standard reports lag by up to a day; Realtime and DebugView are instant.

## Checking events with DebugView

Install the Google Analytics Debugger Chrome extension, switch it on, reload
the site, and open GA → **Admin → DebugView**. Click around and each
`page_view` and event below appears as it's sent.

## Events

| Event                        | When it fires                                  | Params                                         |
| ---------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| `page_view`                  | A page opens                                   | page name (see below)                          |
| `project_created`            | A project is made                              | none                                           |
| `wall_added`                 | A wall is added to a project                   | none                                           |
| `obstruction_added`          | A door, window, outlet etc. is marked on a wall | `obstruction_kind`: `door` / `window` / `outlet` / `generic` |
| `poster_added`               | A poster joins a project's library             | `poster_shape`: `rect` / `circle` / `diamond`; `has_image`: `yes` / `no` |
| `poster_image_set`           | An image is set on an existing poster          | none                                           |
| `poster_placed`              | A poster is put on a wall (not every drag)     | none                                           |
| `dimensions_printed`         | A printout PDF is downloaded                   | `length_mode`: `inches` / `feet-inches`; `color`: `yes` / `no`; `dimensions`: `yes` / `no` |
| `project_visibility_changed` | A saved edit makes a project public or private | `visibility`: `public` / `private`             |
| `project_edit_started`       | The owner presses Edit on their project        | none                                           |
| `project_edit_finished`      | The owner leaves edit mode                     | `outcome`: `saved` / `cancelled` / `left` (navigated away and discarded) / `new_project` |
| `wall_photo_added`           | A photo of the finished wall is saved          | `replaced`: `yes` / `no`                       |
| `wall_photo_removed`         | A finished wall photo is removed               | none                                           |

`wall_added`, `poster_added`, `poster_image_set`, `poster_placed` and
`obstruction_added` fire when the change is made in edit mode, so they also
count changes that are later cancelled.

Page names: `home`, `projects`, `project_owner_view` (your own project before
pressing Edit), `project_editor` (your own project in edit mode),
`project_viewer` (someone else's public project). Each is a page view whose
title and path are that name.
Google Analytics also logs its own automatic events, like `first_visit`,
`session_start` and `user_engagement`.

## Adding an event

1. Add it to `AnalyticsEvents` in `app/src/AnalyticsEvents.ts` with its params.
   Event and param names are `snake_case`, up to 40 characters. Params should be
   a few fixed values (a type, yes/no), never anything a person typed or an id.
2. Call `logEvent('your_event', { ... })` where the action succeeds: a
   mutation's `onSuccess` in `app/src/api/queries.ts`, or the `onSuccess`
   option of a `mutate` call when only some uses of that mutation count.
3. To see a new param in reports, add it as a custom dimension in GA (setup
   step 2).
4. Check it in DebugView, then add a row to the table above.

For a new page, call `useScreenView('page_name')` at the top of its route
component.
