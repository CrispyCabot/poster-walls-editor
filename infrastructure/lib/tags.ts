import { Tags } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import type { AppEnvironment } from './AppEnvironment.js';

/**
 * Separates this app's resources from wedding-website's, which share the
 * account. Every taggable resource carries it.
 */
export const PROJECT_TAG = 'poster-walls-editor';

/**
 * Applies the tags every resource in the project must carry.
 *
 * Call this from each stack's constructor rather than once on the `App` in
 * `bin/app.ts`. Both propagate identically at deploy time, but a stack that
 * tags itself is also tagged when something else instantiates it — the test
 * suite builds its own `App`, so app-level tags would be invisible to exactly
 * the assertions meant to protect them.
 *
 * Constructs add their own narrower `component` tag. Those land at the same
 * aspect priority but a deeper scope, so they add a key rather than compete
 * with these.
 */
export function applyStandardTags(scope: Construct, environment: AppEnvironment['name']): void {
  Tags.of(scope).add('project', PROJECT_TAG);
  Tags.of(scope).add('environment', environment);
}
