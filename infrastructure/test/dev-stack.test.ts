import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { DEV, HOSTED_ZONE_ID_PARAMETER } from '../lib/environments.js';
import { MainStack } from '../lib/main-stack.js';
import { PROJECT_TAG } from '../lib/tags.js';

let cached: Template | undefined;

function synth(): Template {
  if (cached === undefined) {
    const app = new App();
    const stack = new MainStack(app, 'DevTestStack', {
      env: { account: '111111111111', region: 'us-east-1' },
      environment: DEV,
      useCustomDomain: true,
    });
    cached = Template.fromStack(stack);
  }
  return cached;
}

function apiEnvironment(t: Template): Record<string, unknown> {
  const fns = t.findResources('AWS::Lambda::Function', {
    Properties: { Environment: { Variables: { WEB_ORIGIN: Match.anyValue() } } },
  });
  const [fn] = Object.values(fns) as { Properties: { Environment: { Variables: Record<string, unknown> } } }[];
  return fn!.Properties.Environment.Variables;
}

describe('dev stack', () => {
  it('creates its own user pool with the pro and admin groups', () => {
    const t = synth();
    t.resourceCountIs('AWS::Cognito::UserPool', 1);
    t.hasResourceProperties('AWS::Cognito::UserPool', { UserPoolName: 'poster-walls-editor-dev-users' });
    t.resourceCountIs('AWS::Cognito::UserPoolClient', 2);
    t.hasResourceProperties('AWS::Cognito::UserPoolGroup', { GroupName: 'pro' });
    t.hasResourceProperties('AWS::Cognito::UserPoolGroup', { GroupName: 'admin' });
  });

  it('never reads the shared pool', () => {
    const parameters = Object.values(synth().toJSON().Parameters ?? {}) as { Default?: string }[];
    expect(parameters.map((p) => p.Default)).not.toContain('/core/auth/user-pool-id');
  });

  it('adds its records to the production zone instead of creating one', () => {
    const t = synth();
    t.resourceCountIs('AWS::Route53::HostedZone', 0);
    const parameters = Object.values(t.toJSON().Parameters ?? {}) as { Default?: string }[];
    expect(parameters.map((p) => p.Default)).toContain(HOSTED_ZONE_ID_PARAMETER);
    t.hasResourceProperties('AWS::Route53::RecordSet', { Name: 'dev.poster-editor.chrisbridewell.dev.', Type: 'A' });
    t.hasResourceProperties('AWS::Route53::RecordSet', { Name: 'dev.poster-editor.chrisbridewell.dev.', Type: 'AAAA' });
    t.hasResourceProperties('AWS::Route53::RecordSet', { Name: 'api.dev.poster-editor.chrisbridewell.dev.', Type: 'A' });
  });

  it('deletes accounts with its own function, not the shared one', () => {
    const t = synth();
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'poster-walls-editor-dev-account-deletion',
      ReservedConcurrentExecutions: DEV.limits.accountPurgeReservedConcurrency,
    });
    expect(apiEnvironment(t).ACCOUNT_DELETION_FUNCTION).toMatchObject({ Ref: expect.any(String) });
    t.resourcePropertiesCountIs('AWS::SSM::Parameter', { Name: Match.stringLikeRegexp('^/core/account-deletion/') }, 0);
    t.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([Match.objectLike({ Action: 'cognito-idp:AdminDeleteUser' })]),
      },
    });
  });

  it('keeps its Paddle secrets apart from production', () => {
    expect(apiEnvironment(synth())).toMatchObject({
      PADDLE_API_KEY_PARAMETER: '/poster-walls-editor-dev/paddle/api-key',
      PADDLE_WEBHOOK_SECRET_PARAMETER: '/poster-walls-editor-dev/paddle/webhook-secret',
    });
  });

  it('uses the lower dev limits', () => {
    const t = synth();
    t.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      DefaultRouteSettings: { ThrottlingRateLimit: DEV.limits.apiRateLimit, ThrottlingBurstLimit: DEV.limits.apiBurstLimit },
    });
    t.hasResourceProperties('AWS::Lambda::Function', {
      ReservedConcurrentExecutions: DEV.limits.apiReservedConcurrency,
      Environment: { Variables: { WEB_ORIGIN: 'https://dev.poster-editor.chrisbridewell.dev' } },
    });
    t.hasResourceProperties('AWS::DynamoDB::GlobalTable', {
      WriteOnDemandThroughputSettings: { MaxWriteRequestUnits: DEV.limits.tableMaxWriteRequestUnits },
    });
    expect(apiEnvironment(t)).toMatchObject({ EXPORT_MAX_PROJECTS: String(DEV.limits.exportMaxProjects) });
  });

  it('skips the production-only alarms, WAF and backups and is disposable', () => {
    const t = synth();
    t.resourceCountIs('AWS::CloudWatch::Alarm', 0);
    t.resourceCountIs('AWS::WAFv2::WebACL', 0);
    t.hasResource('AWS::DynamoDB::GlobalTable', { DeletionPolicy: 'Delete' });
    t.hasResourceProperties('AWS::DynamoDB::GlobalTable', {
      Replicas: [Match.objectLike({ PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: false } })],
    });
  });

  it('asks search engines not to index the dev site', () => {
    synth().hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
      ResponseHeadersPolicyConfig: {
        CustomHeadersConfig: { Items: [{ Header: 'X-Robots-Tag', Value: 'noindex, nofollow', Override: true }] },
      },
    });
  });

  it('tags every resource as the dev environment of this project', () => {
    const resources = Object.values(synth().toJSON().Resources) as { Properties?: { Tags?: unknown } }[];
    const tagged = resources.filter((r) => Array.isArray(r.Properties?.Tags));
    expect(tagged.length).toBeGreaterThan(0);
    for (const resource of tagged) {
      expect(resource.Properties!.Tags).toEqual(
        expect.arrayContaining([
          { Key: 'project', Value: PROJECT_TAG },
          { Key: 'environment', Value: 'dev' },
        ]),
      );
    }
  });
});
