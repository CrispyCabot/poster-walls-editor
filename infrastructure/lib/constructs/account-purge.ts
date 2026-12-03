import { Duration, RemovalPolicy, Tags } from 'aws-cdk-lib';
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

export const ACCOUNT_PURGE_RESERVED_CONCURRENCY = 2;
export const ACCOUNT_PURGE_FUNCTION_NAME = `${PROJECT_TAG}-account-purge`;
export const ACCOUNT_PURGER_PARAMETER = `/core/account-deletion/purgers/${PROJECT_TAG}`;

export interface AccountPurgeConstructProps {
  readonly table: dynamodb.TableV2;
  readonly imagesBucket: s3.Bucket;
}

/** Called by the shared account-deletion Lambda to remove one user's data from this app. */
export class AccountPurgeConstruct extends Construct {
  readonly fn: NodejsFunction;

  constructor(scope: Construct, id: string, props: AccountPurgeConstructProps) {
    super(scope, id);
    Tags.of(this).add('component', 'account-deletion');

    const logGroup = new logs.LogGroup(this, 'FnLogGroup', {
      logGroupName: `/aws/lambda/${ACCOUNT_PURGE_FUNCTION_NAME}`,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    this.fn = new NodejsFunction(this, 'Fn', {
      functionName: ACCOUNT_PURGE_FUNCTION_NAME,
      entry: fileURLToPath(new URL('../../../api/src/accountPurge.ts', import.meta.url)),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 512,
      timeout: Duration.seconds(20),
      reservedConcurrentExecutions: ACCOUNT_PURGE_RESERVED_CONCURRENCY,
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

    new ssm.StringParameter(this, 'PurgerRegistration', {
      parameterName: ACCOUNT_PURGER_PARAMETER,
      stringValue: this.fn.functionName,
      description: 'Purge Lambda the shared account-deletion function invokes for poster-walls-editor',
    });
  }
}
