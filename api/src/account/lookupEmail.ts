import {
  CognitoIdentityProviderClient,
  GetUserCommand,
  NotAuthorizedException,
} from '@aws-sdk/client-cognito-identity-provider';
import { ApiError } from '../errors.js';

export type LookupEmail = (accessToken: string) => Promise<string | null>;

let client: CognitoIdentityProviderClient | undefined;

function cognito(): CognitoIdentityProviderClient {
  const userPoolId = process.env.USER_POOL_ID;
  if (userPoolId === undefined || userPoolId === '') throw new Error('USER_POOL_ID is not set');
  client ??= new CognitoIdentityProviderClient({ region: userPoolId.split('_')[0]! });
  return client;
}

/**
 * GetUser reads the caller's own attributes with their access token, so the
 * API needs no IAM access to the pool. It refuses tokens without the
 * aws.cognito.signin.user.admin scope, such as sessions from the old hosted UI.
 */
export const lookupEmail: LookupEmail = async (accessToken) => {
  try {
    const result = await cognito().send(new GetUserCommand({ AccessToken: accessToken }));
    return result.UserAttributes?.find((attribute) => attribute.Name === 'email')?.Value ?? null;
  } catch (err) {
    if (err instanceof NotAuthorizedException) {
      throw new ApiError(401, 'sign_in_again', 'Sign out and sign in again, then download your data.');
    }
    throw err;
  }
};
