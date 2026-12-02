import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { PROFILE, userPk } from '@pwe/shared';
import type { AuthedUser } from '../auth.js';
import { docClient, tableName } from '../db/client.js';
import type { Account } from './Account.js';
import type { Limits } from './Limits.js';
import { PLAN_LIMITS, PRO_GROUPS, type Plan, isPlan } from './plans.js';

export function resolveAccount(
  user: AuthedUser,
  profile: { plan?: unknown; limits?: unknown } | undefined,
): Account {
  const inProGroup = user.groups.some((g) => PRO_GROUPS.includes(g));
  const plan: Plan = inProGroup ? 'pro' : isPlan(profile?.plan) ? profile.plan : 'free';
  const limits: Limits = { ...PLAN_LIMITS[plan] };
  const overrides = (profile?.limits ?? {}) as Partial<Record<keyof Limits, unknown>>;
  for (const key of Object.keys(limits) as (keyof Limits)[]) {
    const value = overrides[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) limits[key] = value;
  }
  return { plan, limits };
}

/** The PROFILE item's `plan` picks the tier and its `limits` map overrides single values. */
export async function accountFor(user: AuthedUser): Promise<Account> {
  const result = await docClient().send(
    new GetCommand({ TableName: tableName(), Key: { PK: userPk(user.sub), SK: PROFILE } }),
  );
  return resolveAccount(user, result.Item);
}
