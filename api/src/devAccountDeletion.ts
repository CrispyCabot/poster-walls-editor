import { AdminDeleteUserCommand, CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import type { AccountDeletionRequest } from './account/AccountDeletionRequest.js';
import type { AccountDeletionResult } from './account/AccountDeletionResult.js';
import { isUserSub } from './account/isUserSub.js';
import { purgeAccount } from './account/purgeAccount.js';

const cognito = new CognitoIdentityProviderClient({});

/** Dev's stand-in for the shared account-deletion Lambda, which only knows the shared pool. */
export async function handler(event: AccountDeletionRequest): Promise<AccountDeletionResult> {
  if (!isUserSub(event.sub)) throw new Error('sub must be a Cognito user sub');
  const userPoolId = process.env.USER_POOL_ID;
  if (userPoolId === undefined || userPoolId === '') throw new Error('USER_POOL_ID is not set');

  const summary = await purgeAccount(event.sub);
  // The dev pool signs in by email only, so every username is the user's sub.
  await cognito.send(new AdminDeleteUserCommand({ UserPoolId: userPoolId, Username: event.sub }));
  console.log(JSON.stringify({ msg: 'account deleted', sub: event.sub, requestedBy: event.requestedBy, ...summary }));
  return { deleted: true, purged: ['poster-walls-editor'], failed: [] };
}
