import { Duration, RemovalPolicy, Tags } from 'aws-cdk-lib';
import type * as cognito from 'aws-cdk-lib/aws-cognito';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import type * as s3 from 'aws-cdk-lib/aws-s3';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';
import { fileURLToPath } from 'node:url';
import { PROJECT_TAG } from '../tags.js';

export const ACCOUNT_PURGER_PARAMETER = `/core/account-deletion/purgers/${PROJECT_TAG}`;

export interface AccountPurgeConstructProps {
  readonly table: dynamodb.TableV2;
  readonly imagesBucket: s3.Bucket;
  readonly functionName: string;
  readonly reservedConcurrency: number;
  /**
   * Dev's own pool, which the shared account-deletion Lambda does not know.
   * Given one, the function deletes the user from it after purging and is
   * what the API invokes directly. Without one, it registers with the shared
   * Lambda, which invokes it.
   */
  readonly ownUserPool?: cognito.IUserPool;
}

/** Removes one user's data from this app. */
export class AccountPurgeConstruct extends Construct {
  readonly fn: NodejsFunction;

  constructor(scope: Construct, id: string, props: AccountPurgeConstructProps) {
    super(scope, id);
    Tags.of(this).add('component', 'account-deletion');

    const logGroup = new logs.LogGroup(this, 'FnLogGroup', {
      logGroupName: `/aws/lambda/${props.functionName}`,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    this.fn = new NodejsFunction(this, 'Fn', {
      functionName: props.functionName,
      entry: fileURLToPath(
        new URL(props.ownUserPool === undefined ? '../../../api/src/accountPurge.ts' : '../../../api/src/devAccountDeletion.ts', import.meta.url),
      ),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 512,
      timeout: Duration.seconds(20),
      reservedConcurrentExecutions: props.reservedConcurrency,
      logGroup,
      environment: {
        TABLE_NAME: props.table.tableName,
        IMAGES_BUCKET: props.imagesBucket.bucketName,
        NODE_OPTIONS: '--enable-source-maps',
      },
      bundling: {
        externalModules: ['@aws-sdk/*'],
        minify: true,
        sourceMap: true,
      },
    });

    props.table.grant(this.fn, 'dynamodb:Query', 'dynamodb:BatchWriteItem');

    this.fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['s3:ListBucketVersions'],
        resources: [props.imagesBucket.bucketArn],
        conditions: { StringLike: { 's3:prefix': ['i/*', 'incoming/*'] } },
      }),
    );
    this.fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['s3:DeleteObject', 's3:DeleteObjectVersion'],
        resources: [props.imagesBucket.arnForObjects('i/*'), props.imagesBucket.arnForObjects('incoming/*')],
      }),
    );

    if (props.ownUserPool !== undefined) {
      this.fn.addEnvironment('USER_POOL_ID', props.ownUserPool.userPoolId);
      props.ownUserPool.grant(this.fn, 'cognito-idp:AdminDeleteUser');
      return;
    }

    new ssm.StringParameter(this, 'PurgerRegistration', {
      parameterName: ACCOUNT_PURGER_PARAMETER,
      stringValue: this.fn.functionName,
      description: 'Purge Lambda the shared account-deletion function invokes for poster-walls-editor',
    });
  }
}
