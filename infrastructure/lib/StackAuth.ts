import type * as cognito from 'aws-cdk-lib/aws-cognito';

export interface StackAuth {
  readonly userPool: cognito.IUserPool;
  readonly webClientId: string;
  readonly hostedDomain: string;
  /** Set only when this stack created the pool, so it also deletes users from it. */
  readonly ownedPool: cognito.IUserPool | undefined;
}
