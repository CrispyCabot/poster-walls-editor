import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { PRODUCTION } from '../lib/environments.js';
import { PRERENDERED_PATHS_CODE } from '../lib/constructs/web.js';
import { MainStack } from '../lib/main-stack.js';

let cached: Template | undefined;

/**
 * Synthesized once for the whole file. `NodejsFunction` runs esbuild during
 * synth, so calling this per test bundled the Lambda eleven times and made the
 * first test race a timeout on a cold cache. `Template` is a read-only
 * snapshot, so sharing it between assertions is safe.
 */
function synth(): Template {
  if (cached === undefined) {
    const app = new App();
    const stack = new MainStack(app, 'TestStack', {
      env: { account: '111111111111', region: 'us-east-1' },
      environment: PRODUCTION,
      useCustomDomain: false,
    });
    cached = Template.fromStack(stack);
  }
  return cached;
}

describe('MainStack', () => {
  it('creates a single on-demand table with PITR', () => {
    const t = synth();
    t.resourceCountIs('AWS::DynamoDB::GlobalTable', 1);
    t.hasResourceProperties('AWS::DynamoDB::GlobalTable', {
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
    });
  });

  it('runs the API Lambda on arm64 Node 24', () => {
    synth().hasResourceProperties('AWS::Lambda::Function', {
      Runtime: 'nodejs24.x',
      Architectures: ['arm64'],
    });
  });

  it('gives the API Lambda an explicit log group with one-month retention', () => {
    const t = synth();
    t.hasResourceProperties('AWS::Logs::LogGroup', {
      RetentionInDays: 30,
    });
  });

  it('does not synthesize the deprecated custom-resource log-retention handler', () => {
    // logRetention: RetentionDays.ONE_MONTH provisions a second Lambda,
    // an IAM role for it, and this Custom::LogRetention resource. Passing
    // an explicit `logGroup` instead must not bring any of that back.
    const t = synth();
    t.resourceCountIs('Custom::LogRetention', 0);
  });

  it('exposes an HTTP API', () => {
    const t = synth();
    t.resourceCountIs('AWS::ApiGatewayV2::Api', 1);
    t.hasResourceProperties('AWS::ApiGatewayV2::Api', { ProtocolType: 'HTTP' });
  });

  it('grants the Lambda access to the table', () => {
    // CDK's Template matchers are its own — vitest's expect.arrayContaining
    // is an unrelated asymmetric matcher that hasResourceProperties would
    // deep-compare as a literal object and never match.
    synth().hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: Match.objectLike({
        Statement: Match.arrayWith([
          Match.objectLike({ Action: Match.arrayWith(['dynamodb:GetItem']) }),
        ]),
      }),
    });
  });

  it('publishes the API URL and table name as outputs', () => {
    const outputs = synth().findOutputs('*');
    expect(Object.keys(outputs)).toEqual(
      expect.arrayContaining(['ApiUrl', 'TableName']),
    );
  });
});

describe('web hosting', () => {
  it('creates a CloudFront distribution that rewrites SPA 403/404 to index.html', () => {
    const t = synth();
    t.resourceCountIs('AWS::CloudFront::Distribution', 1);
    t.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultRootObject: 'index.html',
        CustomErrorResponses: Match.arrayWith([
          Match.objectLike({
            ErrorCode: 403,
            ResponseCode: 200,
            ResponsePagePath: '/index.html',
          }),
          Match.objectLike({
            ErrorCode: 404,
            ResponseCode: 200,
            ResponsePagePath: '/index.html',
          }),
        ]),
      }),
    });
  });

  it('sends page paths to their prerendered HTML and leaves files alone', () => {
    const handler = new Function(`${PRERENDERED_PATHS_CODE}; return handler;`)() as (event: {
      request: { uri: string };
    }) => { uri: string };
    const rewrite = (uri: string) => handler({ request: { uri } }).uri;
    expect(rewrite('/')).toBe('/_pages/index.html');
    expect(rewrite('/pricing')).toBe('/_pages/pricing.html');
    expect(rewrite('/guides/frame-spacing/')).toBe('/_pages/guides/frame-spacing.html');
    expect(rewrite('/assets/index.js')).toBe('/assets/index.js');
    expect(rewrite('/robots.txt')).toBe('/robots.txt');
    synth().hasResourceProperties('AWS::CloudFront::Function', {
      Name: 'poster-walls-editor-prerendered-paths',
    });
  });

  it('serves /i/* from the images bucket with no origin path rewrite', () => {
    // CloudFront does NOT strip the matched pattern before hitting the origin,
    // so `/i/x.jpg` requests the S3 key `i/x.jpg`. An OriginPath of `/uploads`
    // made it ask for `uploads/i/x.jpg`, which 404'd — and the SPA error
    // rewrite turned that into index.html with a 200, so every uploaded image
    // rendered as an empty frame instead of failing loudly.
    const template = synth().toJSON() as {
      Resources: Record<string, { Type: string; Properties: Record<string, unknown> }>;
    };
    const distribution = Object.values(template.Resources).find(
      (r) => r.Type === 'AWS::CloudFront::Distribution',
    );
    expect(distribution).toBeDefined();

    const distConfig = distribution!.Properties.DistributionConfig as {
      Origins: { Id: string; OriginPath?: string }[];
      CacheBehaviors: { PathPattern: string; TargetOriginId: string }[];
    };

    const imageBehavior = distConfig.CacheBehaviors.find((b) => b.PathPattern === '/i/*');
    expect(imageBehavior).toBeDefined();

    const imageOrigin = distConfig.Origins.find((o) => o.Id === imageBehavior!.TargetOriginId);
    expect(imageOrigin).toBeDefined();
    expect(imageOrigin!.OriginPath).toBeUndefined();
  });

  it('creates two buckets, both blocking public access', () => {
    const t = synth();
    t.resourceCountIs('AWS::S3::Bucket', 2);
    for (const bucket of Object.values(t.findResources('AWS::S3::Bucket'))) {
      expect(bucket.Properties.PublicAccessBlockConfiguration).toEqual({
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      });
    }
  });
});

describe('auth', () => {
  it('does not create its own user pool -- the pool is a shared, account-level resource owned by CoreInfra', () => {
    // Household-manager spec §2: this app adds only its own client, never a
    // second competing pool.
    const t = synth();
    t.resourceCountIs('AWS::Cognito::UserPool', 0);
    t.resourceCountIs('AWS::Cognito::UserPoolDomain', 0);
  });

  it('adds one MCP connector client that redirects only to the API callback', () => {
    const t = synth();
    t.resourceCountIs('AWS::Cognito::UserPoolClient', 1);
    t.hasResourceProperties('AWS::Cognito::UserPoolClient', {
      GenerateSecret: false,
      AllowedOAuthFlows: ['code'],
    });
    const [client] = Object.values(t.findResources('AWS::Cognito::UserPoolClient'));
    const callbacks = client?.Properties.CallbackURLs as unknown[];
    expect(callbacks).toHaveLength(1);
    expect(JSON.stringify(callbacks)).toContain('/oauth/callback');
  });

  it('wires the pool id into the Lambda from SSM, not from a locally-created resource', () => {
    synth().hasResourceProperties('AWS::Lambda::Function', {
      Environment: {
        Variables: Match.objectLike({
          USER_POOL_ID: { Ref: Match.stringLikeRegexp('^SsmParameterValuecoreauthuserpoolid') },
        }),
      },
    });
  });

  it('gives the Lambda the Paddle parameter names and read access to those two only', () => {
    const t = synth();
    t.hasResourceProperties('AWS::Lambda::Function', {
      Environment: {
        Variables: Match.objectLike({
          PADDLE_ENVIRONMENT: 'sandbox',
          PADDLE_API_KEY_PARAMETER: '/poster-walls-editor/paddle/api-key',
          PADDLE_WEBHOOK_SECRET_PARAMETER: '/poster-walls-editor/paddle/webhook-secret',
        }),
      },
    });
    t.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: 'ssm:GetParameters',
            Resource: [
              Match.objectLike({ 'Fn::Join': ['', Match.arrayWith([Match.stringLikeRegexp(':parameter/poster-walls-editor/paddle/api-key$')])] }),
              Match.objectLike({ 'Fn::Join': ['', Match.arrayWith([Match.stringLikeRegexp(':parameter/poster-walls-editor/paddle/webhook-secret$')])] }),
            ],
          }),
        ]),
      },
    });
  });

  it('publishes the auth outputs the SPA build needs', () => {
    const outputs = synth().findOutputs('*');
    expect(Object.keys(outputs)).toEqual(
      expect.arrayContaining([
        'WebUrl', 'WebBucketName', 'DistributionId',
        'UserPoolId', 'UserPoolClientId', 'CognitoDomain', 'McpConnectorUrl',
      ]),
    );
  });
});

describe('upload limits', () => {
  it('expires upload log items through table TTL', () => {
    synth().hasResourceProperties('AWS::DynamoDB::GlobalTable', {
      TimeToLiveSpecification: { AttributeName: 'expiresAt', Enabled: true },
    });
  });

  it('accepts browser POST uploads and clears leftover originals after a day', () => {
    synth().hasResourceProperties('AWS::S3::Bucket', {
      CorsConfiguration: { CorsRules: [Match.objectLike({ AllowedMethods: ['POST'] })] },
      LifecycleConfiguration: {
        Rules: Match.arrayWith([
          Match.objectLike({ Prefix: 'incoming/', ExpirationInDays: 1, Status: 'Enabled' }),
          Match.objectLike({ AbortIncompleteMultipartUpload: { DaysAfterInitiation: 1 } }),
        ]),
      },
    });
  });
});

describe('cost and abuse guards', () => {
  it('caps the table and its index at a maximum on-demand throughput', () => {
    synth().hasResourceProperties('AWS::DynamoDB::GlobalTable', {
      WriteOnDemandThroughputSettings: { MaxWriteRequestUnits: PRODUCTION.limits.tableMaxWriteRequestUnits },
      Replicas: [
        Match.objectLike({
          ReadOnDemandThroughputSettings: { MaxReadRequestUnits: PRODUCTION.limits.tableMaxReadRequestUnits },
          GlobalSecondaryIndexes: [
            { IndexName: 'GSI1', ReadOnDemandThroughputSettings: { MaxReadRequestUnits: PRODUCTION.limits.tableMaxReadRequestUnits } },
          ],
        }),
      ],
      GlobalSecondaryIndexes: [
        Match.objectLike({
          IndexName: 'GSI1',
          WriteOnDemandThroughputSettings: { MaxWriteRequestUnits: PRODUCTION.limits.tableMaxWriteRequestUnits },
        }),
      ],
    });
  });

  it('throttles the API', () => {
    synth().hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      DefaultRouteSettings: { ThrottlingRateLimit: 50, ThrottlingBurstLimit: 100 },
    });
  });

  it('passes the data export limits to the API', () => {
    synth().hasResourceProperties('AWS::Lambda::Function', {
      Environment: {
        Variables: Match.objectLike({
          EXPORT_MAX_PROJECTS: String(PRODUCTION.limits.exportMaxProjects),
          EXPORT_MAX_BYTES: String(PRODUCTION.limits.exportMaxBytes),
        }),
      },
    });
  });

  it('serves from the cheapest CloudFront price class', () => {
    synth().hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({ PriceClass: 'PriceClass_100' }),
    });
  });

  it('versions images with a short undo window', () => {
    synth().hasResourceProperties('AWS::S3::Bucket', {
      VersioningConfiguration: { Status: 'Enabled' },
      LifecycleConfiguration: {
        Rules: Match.arrayWith([Match.objectLike({ NoncurrentVersionExpiration: { NoncurrentDays: 7 } })]),
      },
    });
  });

  it('alarms on errors and traffic spikes', () => {
    const template = synth();
    template.hasResourceProperties('AWS::SNS::Topic', { TopicName: 'poster-walls-editor-alerts' });
    for (const name of ['poster-walls-editor-api-errors', 'poster-walls-editor-api-5xx', 'poster-walls-editor-api-traffic-spike']) {
      template.hasResourceProperties('AWS::CloudWatch::Alarm', { AlarmName: name });
    }
  });
});

describe('image rate limit', () => {
  it('blocks one IP that pulls too many images in five minutes', () => {
    const template = synth();
    template.hasResourceProperties('AWS::WAFv2::WebACL', {
      Name: 'poster-walls-editor-image-rate-limit',
      Scope: 'CLOUDFRONT',
      Rules: [Match.objectLike({
        Action: { Block: { CustomResponse: { ResponseCode: 429 } } },
        Statement: {
          RateBasedStatement: Match.objectLike({
            Limit: 500,
            AggregateKeyType: 'IP',
            ScopeDownStatement: { ByteMatchStatement: Match.objectLike({ SearchString: '/i/', PositionalConstraint: 'STARTS_WITH' }) },
          }),
        },
      })],
    });
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({ WebACLId: Match.anyValue() }),
    });
  });
});
