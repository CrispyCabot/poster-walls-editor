# @pwe/infrastructure

Every AWS resource this project uses, as [CDK](https://docs.aws.amazon.com/cdk/)
v2 in TypeScript. Nothing is created by hand in the console.

Each environment is **one stack in `us-east-1`**: `PosterWalls` for
production and `PosterWallsDev` for dev, both built by `MainStack` from an
`AppEnvironment` in `lib/environments.ts`. CloudFront requires its certificate
in us-east-1 regardless of where the rest of the stack sits, so putting it all
there avoids cross-region references.

## Layout

```
bin/app.ts              entrypoint; instantiates the stacks
lib/
  main-stack.ts         composes the constructs below for one environment
  environments.ts       production and dev settings and limits
  bootstrap-stack.ts    GitHub OIDC provider + deploy role
  tags.ts               project/environment tags applied by every stack
  constructs/
    data.ts             DynamoDB table
    api.ts              Lambda + API Gateway HTTP API
    web.ts              S3 buckets + CloudFront (+ WAF in production)
    account-purge.ts    account data purge (production) or deletion (dev)
    dev-user-pool.ts    dev's own Cognito user pool, client and groups
    alarms.ts           production alarms and their SNS topic
test/                   synth assertions
```

## Stacks

| Stack | Deployed by | Contains |
|---|---|---|
| `PosterWalls` | the Deploy workflow, on every push to `main` or run by hand with `prd` or `both` | production, and the `poster-editor.chrisbridewell.dev` hosted zone |
| `PosterWallsDev` | the Deploy workflow, run by hand with `dev` or `both` | dev, with its records in production's hosted zone |
| `PosterWallsBootstrap` | by hand, once, from a local admin identity | the GitHub OIDC provider and the deploy role |

`PosterWallsBootstrap` is deployed by hand, once. GitHub Actions cannot
deploy it, because it is what grants GitHub the ability to deploy anything.

## Tagging

Every taggable resource in both stacks carries three tags. `lib/tags.ts` holds
the two constant ones; the constructs add the third. `test/tags.test.ts` sweeps
every synthesized resource and fails if one is missing any of them.

| Tag | Value | Why |
|---|---|---|
| `project` | `poster-walls-editor` | The account is shared with wedding-website. This is the only thing separating the two in the console and in Cost Explorer. |
| `environment` | `prd` or `dev` | Which environment a resource belongs to. The bootstrap stack is `prd`. |
| `component` | `data`, `api`, `auth`, `web`, `media`, `dns`, `ci-cd` | Which part of the system a resource belongs to. |

`media` is the images bucket only, overriding the `web` its construct applies.
That bucket is `RETAIN`ed, grows with usage, and holds the one thing here that
cannot be rebuilt from a `git push` — worth separating from the build-output
bucket in cost reports and in any "what is safe to delete" audit. The override
passes an explicit `priority: 200` so it does not depend on aspect visit order.

`applyStandardTags(this, environment)` is called from each stack's **constructor**, not once
on the `App` in `bin/app.ts`. Both propagate identically at deploy time, but the
test suite builds its own `App`, so app-level tags would be invisible to exactly
the assertions meant to protect them.

Two things tag aspects do not reach, and neither is a bug:

- `CustomResourceProvider` resources — the OIDC provider's handler and the
  auto-delete-objects handler, plus their roles. They are synthesized outside
  the construct tree, so no aspect visits them.
- `AWS::Route53::RecordSet`. Record sets are not taggable in CloudFormation at
  all; the hosted zone that holds them is.

Tags surface under four different shapes in the synthesized template, which is
why `tags.test.ts` normalizes before asserting: a `Tags` list (S3, CloudFront,
Lambda, IAM, ACM, Logs), a `Tags` **map** (API Gateway v2), `UserPoolTags`
(Cognito), and `HostedZoneTags` (Route 53). `TableV2` is a fifth case — it
synthesizes to `AWS::DynamoDB::GlobalTable`, whose tags sit on each regional
replica rather than at the top level.

## Commands

```bash
npx cdk synth --quiet     # generate templates; no AWS access needed
npx cdk diff              # compare against what is deployed
npx cdk deploy PosterWalls --require-approval never      # production
npx cdk deploy PosterWallsDev --require-approval never   # dev; production must exist first
```

`cdk.out/` is generated and git-ignored.

## Type checking

This workspace sets `composite: false`, so it is **not** a `tsc --build`
project reference. The root `typecheck` script covers it with a separate
`tsc -p infrastructure/tsconfig.json --noEmit` pass.

Do not rely on `cdk synth` or the tests to catch type errors — `cdk synth` runs
through `tsx` and vitest runs through esbuild, and both strip types without
checking them. Run `npm run typecheck` from the repo root.

## Notes

- The custom domain is behind the `useCustomDomain` flag, which is on for both
  stacks.
- Production writes its hosted zone's id to SSM `/poster-walls-editor/dns/hosted-zone-id`;
  the dev stack reads it at deploy time to add its records and validate its
  certificate in that zone.
- The construct id for the API's default integration must not be `Default` —
  `constructs` strips path components with that name when hashing logical IDs,
  which collides with the HttpApi's own default route and breaks synth.
- The API Lambda gets an explicit `logs.LogGroup` (one-month retention,
  `RemovalPolicy.DESTROY`) passed via the `logGroup` prop, not the deprecated
  `logRetention` option. `logRetention` synthesizes a second Lambda, IAM role,
  and `Custom::LogRetention` resource just to set a retention policy, and its
  handler asset periodically gets corrupted by OneDrive on this machine
  (`EINVAL: invalid argument, readlink`), taking out every infra test until
  `npm ci` is re-run. The explicit `logGroup` is deliberately left unnamed:
  the function's original auto-created group (`/aws/lambda/<function-name>`)
  already exists in production, and giving the new `LogGroup` that same name
  would make CloudFormation try to CREATE it and fail with "already exists".
  Leaving the name unset lets CloudFormation generate a fresh, non-colliding
  name; the old group is simply orphaned (stops getting new log entries).
- Production's poster images and table use `RemovalPolicy.RETAIN`; deleting
  them would break saved arrangements and any share link already handed out.
  Dev's are `DESTROY`, so deleting `PosterWallsDev` removes its data too.
- GitHub's OIDC `sub` claim uses immutable numeric IDs, not plain names:
  `repo:<owner>@<ownerId>/<repo>@<repoId>:ref:...`. The trust policy is pinned
  to `githubOwnerId`/`githubRepoId` for this reason — matching only the plain
  name form silently never matches, and a rename or impersonation risk is
  avoided as a side benefit.

## Testing

From the repo root:

```bash
npx vitest run infrastructure
```

These are synth assertions — they build templates in memory and never touch AWS.
