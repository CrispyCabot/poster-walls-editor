import { Duration, RemovalPolicy, Tags } from 'aws-cdk-lib';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import type * as acm from 'aws-cdk-lib/aws-certificatemanager';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EnvironmentLimits } from '../EnvironmentLimits.js';

const WASM_PACKAGES = ['@resvg/resvg-wasm'];

// Native, so it is installed for the Lambda's platform rather than bundled.
const SHARP_VERSION = (
  JSON.parse(
    readFileSync(join(dirname(createRequire(import.meta.url).resolve('sharp')), '..', 'package.json'), 'utf8'),
  ) as { version: string }
).version;

/** npm install prunes packages it did not install, so the wasm copy has to come after it. */
export function apiAfterBundling(inputDir: string, outputDir: string): string[] {
  return [
    `npm install --prefix "${outputDir}" --no-save --no-package-lock --no-audit --no-fund --os=linux --cpu=arm64 --libc=glibc sharp@${SHARP_VERSION}`,
    ...WASM_PACKAGES.map((pkg) => `node -e "require('fs').cpSync(process.argv[1], process.argv[2], { recursive: true })" "${inputDir}/node_modules/${pkg}" "${outputDir}/node_modules/${pkg}"`),
  ];
}

export interface ApiConstructProps {
  readonly table: dynamodb.TableV2;
  readonly limits: EnvironmentLimits;
  /**
   * Serve the API from a custom domain. Omitted until DNS is delegated — the
   * certificate cannot validate until the zone answers.
   */
  readonly domainName?: string;
  readonly certificate?: acm.ICertificate;
}

export class ApiConstruct extends Construct {
  readonly httpApi: apigwv2.HttpApi;
  readonly fn: NodejsFunction;
  /** Present only when a custom domain is configured. */
  readonly domain: apigwv2.DomainName | undefined;

  constructor(scope: Construct, id: string, props: ApiConstructProps) {
    super(scope, id);

    // Covers the function, its log group, its execution role, and the HTTP API
    // in front of it — the whole request path, which is what you want selected
    // together when chasing latency or invocation cost.
    Tags.of(this).add('component', 'api');

    // The Lambda's log group already exists in production (auto-created by
    // Lambda on first invocation, named /aws/lambda/<function-name>). We
    // deliberately do NOT set `logGroupName` here: doing so would make
    // CloudFormation try to CREATE a group with that already-existing name
    // and fail with "already exists", rolling back the stack. Leaving the
    // name unset lets CDK/CloudFormation generate a fresh, non-colliding
    // name; the old auto-created group is simply orphaned (stops receiving
    // new logs, ages out per its already-set 30-day retention).
    const logGroup = new logs.LogGroup(this, 'FnLogGroup', {
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    this.fn = new NodejsFunction(this, 'Fn', {
      entry: fileURLToPath(new URL('../../../api/src/lambda.ts', import.meta.url)),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 1024,
      timeout: Duration.seconds(29),
      reservedConcurrentExecutions: props.limits.apiReservedConcurrency,
      logGroup,
      environment: {
        TABLE_NAME: props.table.tableName,
        EXPORT_MAX_PROJECTS: String(props.limits.exportMaxProjects),
        EXPORT_MAX_BYTES: String(props.limits.exportMaxBytes),
        FEEDBACK_HOURLY_LIMIT: String(props.limits.feedbackHourlyLimit),
        FEEDBACK_DAILY_LIMIT: String(props.limits.feedbackDailyLimit),
        NODE_OPTIONS: '--enable-source-maps',
      },
      bundling: {
        externalModules: ['@aws-sdk/*', 'sharp'],
        minify: true,
        sourceMap: true,
        define: { 'import.meta.url': '__importMetaUrl' },
        banner: 'var __importMetaUrl = require("url").pathToFileURL(__filename).href;',
        commandHooks: {
          beforeBundling: () => [],
          beforeInstall: () => [],
          afterBundling: apiAfterBundling,
        },
      },
    });

    props.table.grantReadWriteData(this.fn);

    if (props.domainName !== undefined && props.certificate !== undefined) {
      this.domain = new apigwv2.DomainName(this, 'DomainName', {
        domainName: props.domainName,
        certificate: props.certificate,
      });
    }

    this.httpApi = new apigwv2.HttpApi(this, 'HttpApi', {
      ...(this.domain === undefined
        ? {}
        : {
            defaultDomainMapping: { domainName: this.domain },
          }),
      // Hono owns CORS so preflight and actual responses stay consistent.
      //
      // Deliberately NOT named 'Default': `constructs`' addressOf() hashes
      // path components but skips any literally named "Default" (so trees
      // can be refactored without changing logical IDs). HttpApi's own
      // defaultIntegration route is itself an internal construct named
      // 'DefaultRoute'; naming this integration 'Default' makes its L1
      // resource's hashed path collide with the route's own L1 resource
      // once the "Default" segment is stripped, producing two different
      // CloudFormation resources with the same logical ID
      // ("SectionAlreadyContains") at synth time.
      defaultIntegration: new HttpLambdaIntegration('DefaultIntegration', this.fn),
    });

    const stage = this.httpApi.defaultStage?.node.defaultChild as apigwv2.CfnStage;
    stage.defaultRouteSettings = {
      throttlingRateLimit: props.limits.apiRateLimit,
      throttlingBurstLimit: props.limits.apiBurstLimit,
    };
  }
}
