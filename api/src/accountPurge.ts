import type { PurgeRequest } from './account/PurgeRequest.js';
import type { PurgeSummary } from './account/PurgeSummary.js';
import { purgeAccount } from './account/purgeAccount.js';

const SUB_PATTERN = /^[0-9a-f-]{36}$/i;

export async function handler(event: PurgeRequest): Promise<PurgeSummary> {
  if (typeof event.sub !== 'string' || !SUB_PATTERN.test(event.sub)) throw new Error('sub must be a Cognito user sub');
  const summary = await purgeAccount(event.sub);
  console.log(JSON.stringify({ msg: 'account purged', sub: event.sub, ...summary }));
  return summary;
}
