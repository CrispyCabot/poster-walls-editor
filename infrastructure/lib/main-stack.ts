import { ArnFormat, CfnOutput, Duration, Fn, Stack, Tags, type StackProps } from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';
import { AccountPurgeConstruct } from './constructs/account-purge.js';
import { AlarmsConstruct } from './constructs/alarms.js';
import { ApiConstruct } from './constructs/api.js';
import { DataConstruct } from './constructs/data.js';
import { WebConstruct } from './constructs/web.js';
import { applyStandardTags } from './tags.js';

/** The subdomain the app lives on. Its zone is delegated; the apex is not. */
export const DOMAIN_NAME = 'poster-editor.chrisbridewell.dev';
export const API_DOMAIN_NAME = `api.${DOMAIN_NAME}`;
export const ACCOUNT_DELETION_FUNCTION = 'account-deletion';
/** SecureString parameters written by the deploy workflow from the PADDLE_API_KEY and PADDLE_WEBHOOK_SECRET secrets. */
export const PADDLE_API_KEY_PARAMETER = '/poster-walls-editor/paddle/api-key';
export const PADDLE_WEBHOOK_SECRET_PARAMETER = '/poster-walls-editor/paddle/webhook-secret';

export interface MainStackProps extends StackProps {
  /**
   * Attach the custom domain.
   *
   * This is a two-phase switch, and the order is forced by ACM. The hosted
   * zone is created either way, so its nameservers can be read from the stack
   * outputs and delegated at the registrar. Only once that delegation resolves
   * can a DNS-validated certificate be issued — turn this on before then and
   * the deploy sits for hours waiting on a validation record nothing can see,
   * then rolls back.
   */
  readonly useCustomDomain: boolean;
}

export class MainStack extends Stack {
  constructor(scope: Construct, id: string, props: MainStackProps) {
    super(scope, id, props);

    applyStandardTags(this);

    const data = new DataConstruct(this, 'Data');

    // Created in both phases. A zone with no records costs $0.50/month and is
    // what makes the delegation step possible at all.
    const zone = new route53.PublicHostedZone(this, 'Zone', {
      zoneName: DOMAIN_NAME,
      comment: 'Delegated subdomain; the apex stays with the registrar',
    });
    Tags.of(zone).add('component', 'dns');

    // One certificate covers both names. CloudFront requires us-east-1 and the
    // whole stack lives there, so no cross-region stack is needed.
    const certificate = props.useCustomDomain
      ? new acm.Certificate(this, 'Certificate', {
          domainName: DOMAIN_NAME,
          subjectAlternativeNames: [API_DOMAIN_NAME],
          validation: acm.CertificateValidation.fromDns(zone),
        })
      : undefined;

    if (certificate !== undefined) {
      Tags.of(certificate).add('component', 'dns');
    }

    const web = new WebConstruct(this, 'Web', {
      ...(certificate === undefined
        ? {}
        : { domainName: DOMAIN_NAME, certificate }),
    });

    const webUrl = props.useCustomDomain
      ? `https://${DOMAIN_NAME}`
      : `https://${web.distribution.distributionDomainName}`;

    // The pool is a shared, account-level resource owned by CoreInfra, not by
    // this app (household-manager spec §2). valueForStringParameter resolves
    // at DEPLOY time, so this stack does not need a context lookup or a
    // synth-time AWS call.
    const userPoolId = ssm.StringParameter.valueForStringParameter(this, '/core/auth/user-pool-id');
    const hostedDomain = ssm.StringParameter.valueForStringParameter(this, '/core/auth/hosted-domain');

    const api = new ApiConstruct(this, 'Api', {
      table: data.table,
      ...(certificate === undefined
        ? {}
        : { domainName: API_DOMAIN_NAME, certificate }),
    });

    const apiUrl =
      api.domain === undefined ? api.httpApi.apiEndpoint : `https://${API_DOMAIN_NAME}`;

    const claudeConnectorClient = cognito.UserPool.fromUserPoolId(this, 'SharedUserPool', userPoolId).addClient('ClaudeConnectorClient', {
      generateSecret: false,
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL, cognito.OAuthScope.PROFILE],
        callbackUrls: ['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback'],
      },
      preventUserExistenceErrors: true,
      refreshTokenValidity: Duration.days(90),
      accessTokenValidity: Duration.hours(1),
      idTokenValidity: Duration.hours(1),
    });

    api.fn.addEnvironment('USER_POOL_ID', userPoolId);
    api.fn.addEnvironment('USER_POOL_CLIENT_ID', '5gpb7s7ma6jv08rvag4q5fn6a8');
    api.fn.addEnvironment('WEB_ORIGIN', webUrl);
    api.fn.addEnvironment('IMAGES_BUCKET', web.imagesBucket.bucketName);
    api.fn.addEnvironment('IMAGE_BASE_URL', webUrl);
    api.fn.addEnvironment('API_ORIGIN', apiUrl);
    api.fn.addEnvironment('COGNITO_DOMAIN', `https://${hostedDomain}.auth.${this.region}.amazoncognito.com`);
    api.fn.addEnvironment('MCP_CLIENT_ID', claudeConnectorClient.userPoolClientId);
    // Presigned POSTs delegate the put on incoming/; the API then re-encodes
    // into i/uploads/ and deletes the original.
    web.imagesBucket.grantPut(api.fn, 'incoming/*');
    web.imagesBucket.grantRead(api.fn, 'incoming/*');
    web.imagesBucket.grantDelete(api.fn, 'incoming/*');
    web.imagesBucket.grantPut(api.fn, 'i/uploads/*');
    web.imagesBucket.grantDelete(api.fn, 'i/uploads/*');

    new AccountPurgeConstruct(this, 'AccountPurge', { table: data.table, imagesBucket: web.imagesBucket });

    api.fn.addEnvironment('ACCOUNT_DELETION_FUNCTION', ACCOUNT_DELETION_FUNCTION);
    api.fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['lambda:InvokeFunction'],
        resources: [
          this.formatArn({
            service: 'lambda',
            resource: 'function',
            resourceName: ACCOUNT_DELETION_FUNCTION,
            arnFormat: ArnFormat.COLON_RESOURCE_NAME,
          }),
        ],
      }),
    );

    api.fn.addEnvironment('PADDLE_ENVIRONMENT', process.env.PADDLE_ENVIRONMENT === 'production' ? 'production' : 'sandbox');
    api.fn.addEnvironment('PADDLE_PRO_PRODUCT_ID', process.env.PADDLE_PRO_PRODUCT_ID ?? '');
    api.fn.addEnvironment('PADDLE_API_KEY_PARAMETER', PADDLE_API_KEY_PARAMETER);
    api.fn.addEnvironment('PADDLE_WEBHOOK_SECRET_PARAMETER', PADDLE_WEBHOOK_SECRET_PARAMETER);
    api.fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ssm:GetParameters'],
        resources: [PADDLE_API_KEY_PARAMETER, PADDLE_WEBHOOK_SECRET_PARAMETER].map((name) =>
          this.formatArn({ service: 'ssm', resource: 'parameter', resourceName: name.slice(1) }),
        ),
      }),
    );

    new AlarmsConstruct(this, 'Alarms', { fn: api.fn, httpApi: api.httpApi });

    if (api.domain !== undefined) {
      const toDistribution = route53.RecordTarget.fromAlias(
        new targets.CloudFrontTarget(web.distribution),
      );

      new route53.ARecord(this, 'AppAlias', { zone, target: toDistribution });
      new route53.AaaaRecord(this, 'AppAliasV6', { zone, target: toDistribution });

      new route53.ARecord(this, 'ApiAlias', {
        zone,
        recordName: 'api',
        target: route53.RecordTarget.fromAlias(
          new targets.ApiGatewayv2DomainProperties(
            api.domain.regionalDomainName,
            api.domain.regionalHostedZoneId,
          ),
        ),
      });
    }

    new CfnOutput(this, 'ApiUrl', { value: apiUrl });
    new CfnOutput(this, 'TableName', { value: data.table.tableName });
    new CfnOutput(this, 'WebUrl', { value: webUrl });
    new CfnOutput(this, 'ImagesBucketName', { value: web.imagesBucket.bucketName });
    new CfnOutput(this, 'WebBucketName', { value: web.webBucket.bucketName });
    new CfnOutput(this, 'DistributionId', { value: web.distribution.distributionId });
    new CfnOutput(this, 'UserPoolId', { value: userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: '5gpb7s7ma6jv08rvag4q5fn6a8' });
    new CfnOutput(this, 'McpConnectorUrl', { value: `${apiUrl}/mcp` });
    new CfnOutput(this, 'CognitoDomain', {
      value: `https://${hostedDomain}.auth.${this.region}.amazoncognito.com`,
    });

    // The whole point of phase one: these four go into the registrar.
    new CfnOutput(this, 'ZoneNameServers', {
      description: 'Add these as NS records for host "poster-editor" at your registrar',
      value: Fn.join(', ', zone.hostedZoneNameServers ?? []),
    });
    new CfnOutput(this, 'CustomDomainEnabled', {
      value: String(props.useCustomDomain),
    });
  }
}
