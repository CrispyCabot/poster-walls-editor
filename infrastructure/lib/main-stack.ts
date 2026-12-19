import { ArnFormat, CfnOutput, Duration, Fn, Stack, Tags, type StackProps } from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';
import type { AppEnvironment } from './AppEnvironment.js';
import { AccountPurgeConstruct } from './constructs/account-purge.js';
import { AlarmsConstruct } from './constructs/alarms.js';
import { ApiConstruct } from './constructs/api.js';
import { DataConstruct } from './constructs/data.js';
import { DevUserPoolConstruct } from './constructs/dev-user-pool.js';
import { WebConstruct } from './constructs/web.js';
import { HOSTED_ZONE_ID_PARAMETER, HOSTED_ZONE_NAME } from './environments.js';
import type { StackAuth } from './StackAuth.js';
import { applyStandardTags } from './tags.js';

/** The shared pool's deletion Lambda, owned by chrisbridewell-infrastructure. */
export const SHARED_ACCOUNT_DELETION_FUNCTION = 'account-deletion';
/** The shared pool's web client for this app, defined in chrisbridewell-infrastructure. */
export const SHARED_POOL_WEB_CLIENT_ID = '5gpb7s7ma6jv08rvag4q5fn6a8';

/** chrisbridewell.dev is a verified SES identity in chrisbridewell-infrastructure, which forwards support@ to the owner. */
const FEEDBACK_DOMAIN = 'chrisbridewell.dev';
const FEEDBACK_FROM_ADDRESS = `feedback@${FEEDBACK_DOMAIN}`;
const FEEDBACK_TO = `support@${FEEDBACK_DOMAIN}`;

/** SecureString parameters written by the deploy workflow from the PADDLE_API_KEY and PADDLE_WEBHOOK_SECRET secrets. */
export function paddleParameters(environment: AppEnvironment): { apiKey: string; webhookSecret: string } {
  return {
    apiKey: `/${environment.resourcePrefix}/paddle/api-key`,
    webhookSecret: `/${environment.resourcePrefix}/paddle/webhook-secret`,
  };
}

/** Undefined for the zone apex, which is where production lives. */
function recordNameInZone(domainName: string): string | undefined {
  return domainName === HOSTED_ZONE_NAME ? undefined : domainName.slice(0, -(HOSTED_ZONE_NAME.length + 1));
}

export interface MainStackProps extends StackProps {
  readonly environment: AppEnvironment;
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

    const { environment } = props;
    const isProduction = environment.name === 'prd';
    const domainName = environment.domainName;
    const apiDomainName = `api.${domainName}`;
    const paddle = paddleParameters(environment);

    applyStandardTags(this, environment.name);

    const data = new DataConstruct(this, 'Data', { limits: environment.limits, isProduction });

    const zone = isProduction ? this.createZone() : this.importZone();

    // One certificate covers both names. CloudFront requires us-east-1 and the
    // whole stack lives there, so no cross-region stack is needed.
    const certificate = props.useCustomDomain
      ? new acm.Certificate(this, 'Certificate', {
          domainName,
          subjectAlternativeNames: [apiDomainName],
          validation: acm.CertificateValidation.fromDns(zone),
        })
      : undefined;

    if (certificate !== undefined) {
      Tags.of(certificate).add('component', 'dns');
    }

    const web = new WebConstruct(this, 'Web', {
      resourcePrefix: environment.resourcePrefix,
      isProduction,
      ...(certificate === undefined
        ? {}
        : { domainName, certificate }),
    });

    const webUrl = props.useCustomDomain
      ? `https://${domainName}`
      : `https://${web.distribution.distributionDomainName}`;

    const auth = isProduction ? this.sharedUserPool() : this.devUserPool(environment);

    const api = new ApiConstruct(this, 'Api', {
      table: data.table,
      limits: environment.limits,
      ...(certificate === undefined
        ? {}
        : { domainName: apiDomainName, certificate }),
    });

    const apiUrl =
      api.domain === undefined ? api.httpApi.apiEndpoint : `https://${apiDomainName}`;
    const cognitoDomain = `https://${auth.hostedDomain}.auth.${this.region}.amazoncognito.com`;

    const claudeConnectorClient = auth.userPool.addClient('ClaudeConnectorClient', {
      generateSecret: false,
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL, cognito.OAuthScope.PROFILE],
        callbackUrls: [`${apiUrl}/oauth/callback`],
      },
      preventUserExistenceErrors: true,
      refreshTokenValidity: Duration.days(90),
      accessTokenValidity: Duration.hours(1),
      idTokenValidity: Duration.hours(1),
    });

    api.fn.addEnvironment('USER_POOL_ID', auth.userPool.userPoolId);
    api.fn.addEnvironment('USER_POOL_CLIENT_ID', auth.webClientId);
    api.fn.addEnvironment('WEB_ORIGIN', webUrl);
    api.fn.addEnvironment('IMAGES_BUCKET', web.imagesBucket.bucketName);
    api.fn.addEnvironment('IMAGE_BASE_URL', webUrl);
    api.fn.addEnvironment('API_ORIGIN', apiUrl);
    api.fn.addEnvironment('COGNITO_DOMAIN', cognitoDomain);
    api.fn.addEnvironment('MCP_CLIENT_ID', claudeConnectorClient.userPoolClientId);
    // Presigned POSTs delegate the put on incoming/; the API then re-encodes
    // into i/uploads/ and deletes the original.
    web.imagesBucket.grantPut(api.fn, 'incoming/*');
    web.imagesBucket.grantRead(api.fn, 'incoming/*');
    web.imagesBucket.grantDelete(api.fn, 'incoming/*');
    web.imagesBucket.grantPut(api.fn, 'i/uploads/*');
    web.imagesBucket.grantDelete(api.fn, 'i/uploads/*');

    const accountPurge = new AccountPurgeConstruct(this, 'AccountPurge', {
      table: data.table,
      imagesBucket: web.imagesBucket,
      functionName: isProduction
        ? `${environment.resourcePrefix}-account-purge`
        : `${environment.resourcePrefix}-account-deletion`,
      reservedConcurrency: environment.limits.accountPurgeReservedConcurrency,
      ...(auth.ownedPool === undefined ? {} : { ownUserPool: auth.ownedPool }),
    });
    const accountDeletionFunction = isProduction ? SHARED_ACCOUNT_DELETION_FUNCTION : accountPurge.fn.functionName;

    api.fn.addEnvironment('ACCOUNT_DELETION_FUNCTION', accountDeletionFunction);
    api.fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['lambda:InvokeFunction'],
        resources: [
          this.formatArn({
            service: 'lambda',
            resource: 'function',
            resourceName: accountDeletionFunction,
            arnFormat: ArnFormat.COLON_RESOURCE_NAME,
          }),
        ],
      }),
    );

    api.fn.addEnvironment('PADDLE_ENVIRONMENT', process.env.PADDLE_ENVIRONMENT === 'production' ? 'production' : 'sandbox');
    api.fn.addEnvironment('PADDLE_PRO_PRODUCT_ID', process.env.PADDLE_PRO_PRODUCT_ID ?? '');
    api.fn.addEnvironment('PADDLE_PRICE_MONTHLY', process.env.PADDLE_PRICE_MONTHLY ?? '');
    api.fn.addEnvironment('PADDLE_PRICE_YEARLY', process.env.PADDLE_PRICE_YEARLY ?? '');
    api.fn.addEnvironment('PADDLE_API_KEY_PARAMETER', paddle.apiKey);
    api.fn.addEnvironment('PADDLE_WEBHOOK_SECRET_PARAMETER', paddle.webhookSecret);
    api.fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ssm:GetParameters'],
        resources: [paddle.apiKey, paddle.webhookSecret].map((name) =>
          this.formatArn({ service: 'ssm', resource: 'parameter', resourceName: name.slice(1) }),
        ),
      }),
    );

    api.fn.addEnvironment('FEEDBACK_FROM', `Poster Walls <${FEEDBACK_FROM_ADDRESS}>`);
    api.fn.addEnvironment('FEEDBACK_TO', FEEDBACK_TO);
    api.fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ses:SendEmail'],
        resources: [this.formatArn({ service: 'ses', resource: 'identity', resourceName: FEEDBACK_DOMAIN })],
        conditions: { StringEquals: { 'ses:FromAddress': FEEDBACK_FROM_ADDRESS } },
      }),
    );

    if (isProduction) {
      new AlarmsConstruct(this, 'Alarms', { fn: api.fn, httpApi: api.httpApi });
    }

    if (api.domain !== undefined) {
      const toDistribution = route53.RecordTarget.fromAlias(
        new targets.CloudFrontTarget(web.distribution),
      );
      const appRecordName = recordNameInZone(domainName);
      const appRecord = appRecordName === undefined ? {} : { recordName: appRecordName };

      new route53.ARecord(this, 'AppAlias', { zone, target: toDistribution, ...appRecord });
      new route53.AaaaRecord(this, 'AppAliasV6', { zone, target: toDistribution, ...appRecord });

      new route53.ARecord(this, 'ApiAlias', {
        zone,
        recordName: appRecordName === undefined ? 'api' : `api.${appRecordName}`,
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
    new CfnOutput(this, 'UserPoolId', { value: auth.userPool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: auth.webClientId });
    new CfnOutput(this, 'ExportMaxProjects', { value: String(environment.limits.exportMaxProjects) });
    new CfnOutput(this, 'ExportMaxBytes', { value: String(environment.limits.exportMaxBytes) });
    new CfnOutput(this, 'McpConnectorUrl', { value: `${apiUrl}/mcp` });
    new CfnOutput(this, 'CognitoDomain', { value: cognitoDomain });
    new CfnOutput(this, 'CustomDomainEnabled', {
      value: String(props.useCustomDomain),
    });
  }

  /**
   * Created in both custom-domain phases. A zone with no records costs
   * $0.50/month and is what makes the delegation step possible at all. Its id
   * goes to SSM so the dev stack can add records without a synth-time lookup.
   */
  private createZone(): route53.IHostedZone {
    const zone = new route53.PublicHostedZone(this, 'Zone', {
      zoneName: HOSTED_ZONE_NAME,
      comment: 'Delegated subdomain; the apex stays with the registrar',
    });
    Tags.of(zone).add('component', 'dns');

    const zoneIdParameter = new ssm.StringParameter(this, 'ZoneIdParameter', {
      parameterName: HOSTED_ZONE_ID_PARAMETER,
      stringValue: zone.hostedZoneId,
      description: 'Hosted zone the poster editor dev stack adds its records to',
    });
    Tags.of(zoneIdParameter).add('component', 'dns');

    // The whole point of phase one: these four go into the registrar.
    new CfnOutput(this, 'ZoneNameServers', {
      description: 'Add these as NS records for host "poster-editor" at your registrar',
      value: Fn.join(', ', zone.hostedZoneNameServers ?? []),
    });
    return zone;
  }

  private importZone(): route53.IHostedZone {
    return route53.HostedZone.fromHostedZoneAttributes(this, 'Zone', {
      hostedZoneId: ssm.StringParameter.valueForStringParameter(this, HOSTED_ZONE_ID_PARAMETER),
      zoneName: HOSTED_ZONE_NAME,
    });
  }

  /**
   * The shared pool is owned by CoreInfra, not by this app (household-manager
   * spec §2). valueForStringParameter resolves at deploy time, so there is no
   * synth-time AWS call.
   */
  private sharedUserPool(): StackAuth {
    const userPoolId = ssm.StringParameter.valueForStringParameter(this, '/core/auth/user-pool-id');
    return {
      userPool: cognito.UserPool.fromUserPoolId(this, 'SharedUserPool', userPoolId),
      webClientId: SHARED_POOL_WEB_CLIENT_ID,
      hostedDomain: ssm.StringParameter.valueForStringParameter(this, '/core/auth/hosted-domain'),
      ownedPool: undefined,
    };
  }

  private devUserPool(environment: AppEnvironment): StackAuth {
    const pool = new DevUserPoolConstruct(this, 'Auth', { resourcePrefix: environment.resourcePrefix });
    return {
      userPool: pool.userPool,
      webClientId: pool.webClient.userPoolClientId,
      hostedDomain: pool.hostedDomain,
      ownedPool: pool.userPool,
    };
  }
}
