# Poster Walls Editor

See README.md for layout, commands, plans and the Claude connector.

## Google Play and the privacy policy

The website is live and covered by the shared privacy policy at `https://chrisbridewell.dev/privacy` (`app/src/routes/Privacy.tsx` in CrispyCabot/chrisbridewell-home-website). A Play listing is planned as `dev.chrisbridewell.posterwallseditor` once the Android app exists, drafted in CrispyCabot/chrisbridewell-app-monetization `docs/play-store/poster-walls-editor.md`.

When a change touches data collected or shared (new fields, uploads, analytics, third-party services), sign-in or account deletion, update the privacy policy in the same task. Once the app is on Play, also follow the Play upkeep rule in agent-rules: keep the Data safety answers, store listing, content rating, target audience and reviewer App access notes current, update the drafts in the monetization repo, and end the task by telling the owner exactly which Play Console field to change and the new value.

Console links and which account owns each console are in the README's "Consoles and accounts" section and in `docs/accounts-and-consoles.md` in CrispyCabot/chrisbridewell-app-monetization. When a console ID, link, owning account or the app's Play status changes, update both. This repo is public, so it names the accounts only as the personal Google account and the Play developer account, never their addresses.

## Pricing, help and legal links

- `/pricing` and `/help` are public pages. Their first drafts are in
  CrispyCabot/chrisbridewell-app-monetization `docs/site-pages/`; the published
  pages are now the source of truth. Both state the plan limits as text, so a
  change to `api/src/limits/plans.ts` must update them too.
- Pro shows "Coming soon" on the pricing page until Paddle checkout exists. When
  checkout ships, add the buy button there and the billing section to the help
  page (upgrade, Manage billing, refunds).
- `SiteFooter` links Pricing, Help and the shared Terms, Refunds, Privacy and
  Copyright pages on chrisbridewell.dev (`components/legalLinks.ts`) on every
  route. The sign-in and sign-up screen links Terms and Privacy. Paddle's
  domain review needs these links.

## Account deletion

Every app on the shared Cognito pool deletes accounts the same way (see
`infrastructure/README.md`, "Account deletion", in chrisbridewell-infrastructure).

- **Route**: `DELETE /account` (the API has no version prefix) in
  `api/src/routes/account.ts`. It verifies the bearer token like every other
  route, then synchronously invokes the shared `account-deletion` Lambda
  (`ACCOUNT_DELETION_FUNCTION`) with `{ sub, requestedBy: "poster-walls-editor" }`
  through `api/src/account/requestAccountDeletion.ts`. `{ deleted: true }` gives
  204; anything else, including an invoke error, gives 503 `deletion_failed`.
  Tokens issued to the Claude connector client (`MCP_CLIENT_ID`) get 403, and
  there is no MCP tool for it.
- **Purge Lambda**: `poster-walls-editor-account-purge`
  (`infrastructure/lib/constructs/account-purge.ts`, handler
  `api/src/accountPurge.ts`, logic in `api/src/account/purgeAccount.ts`).
  Input `{ sub, email }`; returns `{ projects, items, objects }` counts and
  throws on any failure. 20 s timeout, reserved concurrency
  `ACCOUNT_PURGE_RESERVED_CONCURRENCY` (2), log group
  `/aws/lambda/poster-walls-editor-account-purge`.
- **Registration**: SSM `StringParameter`
  `/core/account-deletion/purgers/poster-walls-editor` holds the purge
  function's name. The API role may invoke only
  `arn:aws:lambda:<region>:<account>:function:account-deletion`.

### What the purge removes

1. Each project listed under `USER#<sub>` whose `META.ownerId` is the user:
   every item in `PROJECT#<id>` (walls, posters, layouts), with `META` deleted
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
  comes from `custom_data.userId`, which the checkout sets to the Cognito sub
  and Paddle copies onto the subscription. Events for other products (not
  `PADDLE_PRO_PRODUCT_ID`) are ignored, because one Paddle account can sell
  several apps.
- **Ordering**: `nextBilling` drops events older than the stored one for the
  same subscription, and never lets another subscription's end demote a live
  one. Writes are conditional on the record read (`dynamoBillingDb`); after
  two lost races the webhook answers 409 and Paddle retries.
- **Portal**: `POST /billing/portal` creates a customer portal session with
  the API key and returns `urls.general.overview`; never stored.
- **Secrets**: `PADDLE_API_KEY` and `PADDLE_WEBHOOK_SECRET` GitHub secrets are
  written by `deploy.yml` to SSM SecureStrings `/poster-walls-editor/paddle/*`
  (only when they differ), so they stay out of the CloudFormation template.
  The Lambda reads them with `ssm:GetParameters` and caches them for 5 minutes
  (`SECRETS_CACHE_MS`). `PADDLE_ENVIRONMENT` and `PADDLE_PRO_PRODUCT_ID` reach
  the Lambda as environment variables at `cdk deploy`.
- **SPA**: `paddleCheckoutConfig` returns null unless `VITE_PADDLE_CHECKOUT` is
  `true` and the client token and both price IDs are set. `/account` shows the
  checkout to Free users and "Manage billing" to anyone with a `billing`
  record. `/checkout` is public and loads Paddle.js, which opens checkout by
  itself for the `_ptxn` links in Paddle's emails.
- **Local testing**: add the `VITE_PADDLE_*` values to `.env.local` and run
  `npm run dev` with a sandbox token. Webhooks still go to the deployed API, so
  the sandbox webhook secret must be deployed first.
- **Account deletion**: `DELETE /account` first cancels a subscription that is
  not already `canceled`, effective immediately, through Paddle's API
  (`cancelSubscription`). If that fails, or no API key is configured, the
  deletion stops with 503 `deletion_failed` so nobody is charged for a deleted
  account.
