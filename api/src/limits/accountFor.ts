import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { PROFILE, userPk } from '@pwe/shared';
import type { AuthedUser } from '../auth.js';
import { grantsPro, isBillingRecord, toBillingSummary } from '../billing/entitlement.js';
import { docClient, tableName } from '../db/client.js';
import type { Account } from './Account.js';
import type { Limits } from './Limits.js';
import { PLAN_LIMITS, PRO_GROUPS, type Plan, isPlan } from './plans.js';

export function resolveAccount(
  user: AuthedUser,
  profile: { plan?: unknown; limits?: unknown; billing?: unknown } | undefined,
): Account {
  const inProGroup = user.groups.some((g) => PRO_GROUPS.includes(g));
  const billing = isBillingRecord(profile?.billing) ? profile.billing : null;
  const plan: Plan =
    inProGroup || grantsPro(billing) ? 'pro' : isPlan(profile?.plan) ? profile.plan : 'free';
  const limits: Limits = { ...PLAN_LIMITS[plan] };
  const overrides = (profile?.limits ?? {}) as Partial<Record<keyof Limits, unknown>>;
  for (const key of Object.keys(limits) as (keyof Limits)[]) {
    const value = overrides[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) limits[key] = value;
  }
  return billing === null ? { plan, limits } : { plan, limits, billing: toBillingSummary(billing) };
}

/** Pro comes from a shared group, an active Paddle subscription, or `plan` on PROFILE; its `limits` map overrides single values. */
export async function accountFor(user: AuthedUser): Promise<Account> {
  const result = await docClient().send(
    new GetCommand({ TableName: tableName(), Key: { PK: userPk(user.sub), SK: PROFILE } }),
  );
  return resolveAccount(user, result.Item);
}
