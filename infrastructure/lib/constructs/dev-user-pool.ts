import { Fn, RemovalPolicy, Stack, Tags } from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import { Construct } from 'constructs';

export interface DevUserPoolConstructProps {
  readonly resourcePrefix: string;
}

/**
 * Dev's own sign-in, so test accounts never reach the shared pool every live
 * app signs in with. Settings match the shared pool in chrisbridewell-infrastructure.
 */
export class DevUserPoolConstruct extends Construct {
  readonly userPool: cognito.UserPool;
  readonly webClient: cognito.UserPoolClient;
  readonly hostedDomain: string;

  constructor(scope: Construct, id: string, props: DevUserPoolConstructProps) {
    super(scope, id);
    Tags.of(this).add('component', 'auth');

    this.userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: `${props.resourcePrefix}-users`,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: { email: { required: true, mutable: true } },
      passwordPolicy: {
        minLength: 12,
        requireDigits: true,
        requireLowercase: true,
        requireUppercase: true,
        requireSymbols: false,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      mfa: cognito.Mfa.OFF,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    this.webClient = this.userPool.addClient('WebClient', {
      generateSecret: false,
      authFlows: { userSrp: true },
      disableOAuth: true,
      preventUserExistenceErrors: true,
    });

    // Domain prefixes are public and globally unique, so the suffix comes
    // from the stack's UUID rather than the account ID.
    const stackUuid = Fn.select(2, Fn.split('/', Stack.of(this).stackId));
    this.hostedDomain = `${props.resourcePrefix}-${Fn.select(4, Fn.split('-', stackUuid))}`;
    this.userPool.addDomain('Domain', { cognitoDomain: { domainPrefix: this.hostedDomain } });

    for (const [constructId, groupName] of [['AdminGroup', 'admin'], ['ProGroup', 'pro']] as const) {
      new cognito.CfnUserPoolGroup(this, constructId, {
        userPoolId: this.userPool.userPoolId,
        groupName,
        description: `Same meaning as the shared pool's ${groupName} group. Assign members in the AWS console only.`,
      });
    }
  }
}
