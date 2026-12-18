import { Duration, RemovalPolicy, Tags } from 'aws-cdk-lib';
import type * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as wafv2 from 'aws-cdk-lib/aws-wafv2';
import { Construct } from 'constructs';

/** Image requests one IP may make in five minutes before CloudFront answers 429. */
export const IMAGE_REQUESTS_PER_5_MIN = 500;

export const PRERENDERED_PATHS_CODE = `function handler(event) {
  var request = event.request;
  if (request.uri === '/') request.uri = '/_pages/index.html';
  else if (request.uri.indexOf('.') === -1) request.uri = '/_pages' + request.uri.replace(/\\/$/, '') + '.html';
  return request;
}`;

export interface WebConstructProps {
  readonly resourcePrefix: string;
  /**
   * Production keeps uploads through a stack delete and rate-limits image
   * requests with WAF (about $6 a month). Dev's uploads are disposable, it
   * skips WAF, and it asks search engines not to index it.
   */
  readonly isProduction: boolean;
  /**
   * Serve the SPA from a custom domain. Omitted until DNS is delegated —
   * CloudFront will not accept an alias without a validated certificate, and
   * the certificate cannot validate until the zone answers.
   */
  readonly domainName?: string;
  readonly certificate?: acm.ICertificate;
}

export class WebConstruct extends Construct {
  readonly webBucket: s3.Bucket;
  readonly imagesBucket: s3.Bucket;
  readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: WebConstructProps) {
    super(scope, id);

    // Default for everything here: the build-output bucket and the
    // distribution. The images bucket overrides it below. The
    // auto-delete-objects handler CDK adds behind the build bucket stays
    // untagged — `CustomResourceProvider` resources are synthesized outside the
    // construct tree, so tag aspects never visit them.
    Tags.of(this).add('component', 'web');

    const bucketDefaults = {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
    } as const;

    this.webBucket = new s3.Bucket(this, 'WebBucket', {
      ...bucketDefaults,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // Poster images. Retained in production because deleting them would break
    // saved arrangements and any share link already handed out.
    this.imagesBucket = new s3.Bucket(this, 'ImagesBucket', {
      ...bucketDefaults,
      ...(props.isProduction
        ? { removalPolicy: RemovalPolicy.RETAIN }
        : { removalPolicy: RemovalPolicy.DESTROY, autoDeleteObjects: true }),
      versioned: true,
      cors: [{
        allowedMethods: [s3.HttpMethods.POST],
        allowedOrigins: ['*'],
        allowedHeaders: ['*'],
        maxAge: 3000,
      }],
      lifecycleRules: [
        // Originals wait here only until the API re-encodes them.
        { id: 'expire-incoming-uploads', prefix: 'incoming/', expiration: Duration.days(1) },
        { id: 'abort-incomplete-uploads', abortIncompleteMultipartUploadAfter: Duration.days(1) },
        // Versioning is only a short undo window for deleted or overwritten images.
        { id: 'expire-old-versions', noncurrentVersionExpiration: Duration.days(7) },
        { id: 'clear-delete-markers', expiredObjectDeleteMarker: true },
      ],
    });

    // Overrides the construct-level `component: web`. This bucket is the one
    // piece of the web tier holding irreplaceable user uploads, and its storage
    // cost grows with usage while the build-output bucket's does not — worth
    // separating in Cost Explorer and in any "what is safe to delete" audit.
    //
    // The explicit priority is what makes this override deterministic. Tag
    // aspects default to priority 100 and are applied root-first, so a deeper
    // scope would usually win on ordering alone — but that is an implementation
    // detail, and stating the priority means the override cannot silently
    // invert if the visit order ever changes.
    Tags.of(this.imagesBucket).add('component', 'media', { priority: 200 });

    // Both or neither: CloudFront rejects an alias without a certificate that
    // covers it, so passing one without the other would fail at deploy time.
    const customDomain =
      props.domainName !== undefined && props.certificate !== undefined
        ? {
            domainNames: [props.domainName],
            certificate: props.certificate,
            minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
          }
        : {};

    const noIndex = props.isProduction ? {} : { responseHeadersPolicy: this.noIndexHeaders() };

    this.distribution = new cloudfront.Distribution(this, 'Distribution', {
      ...customDomain,
      ...(props.isProduction ? { webAclId: this.imageRateLimit().attrArn } : {}),
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(this.webBucket as s3.IBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        functionAssociations: [
          { function: this.prerenderedPaths(props.resourcePrefix), eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
        ],
        ...noIndex,
      },
      additionalBehaviors: {
        '/i/*': {
          // No originPath. CloudFront does NOT strip the matched pattern before
          // hitting the origin, so `/i/x.jpg` requests the key `i/x.jpg` and
          // objects are stored under `i/` to match. An earlier `originPath` of
          // `/uploads` asked S3 for `uploads/i/x.jpg`, which 404'd — and the
          // SPA error-rewrite below turned that into index.html with a 200, so
          // images silently rendered as blank frames.
          //
          // The `as s3.IBucket` is not redundant: under
          // `exactOptionalPropertyTypes`, `Bucket.isWebsite` is
          // `boolean | undefined` while `IBucket` declares plain `boolean`, so
          // the assignment fails without it.
          origin: origins.S3BucketOrigin.withOriginAccessControl(
            this.imagesBucket as s3.IBucket,
          ),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
          ...noIndex,
        },
      },
      // The SPA owns routing, so unknown paths must return index.html rather
      // than S3's 403/404.
      errorResponses: [
        {
          httpStatus: 403,
          responseHttpStatus: 200,
          responsePagePath: '/index.html',
          ttl: Duration.minutes(5),
        },
        {
          httpStatus: 404,
          responseHttpStatus: 200,
          responsePagePath: '/index.html',
          ttl: Duration.minutes(5),
        },
      ],
    });
  }

  // Serves app/dist/_pages/<path>.html for page paths; one that has none falls back to the SPA's index.html.
  private prerenderedPaths(resourcePrefix: string): cloudfront.Function {
    return new cloudfront.Function(this, 'PrerenderedPaths', {
      functionName: `${resourcePrefix}-prerendered-paths`,
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(PRERENDERED_PATHS_CODE),
    });
  }

  private imageRateLimit(): wafv2.CfnWebACL {
    // CLOUDFRONT-scoped, so the stack must stay in us-east-1 (it already does for the certificate).
    return new wafv2.CfnWebACL(this, 'ImageRateLimit', {
      name: 'poster-walls-editor-image-rate-limit',
      scope: 'CLOUDFRONT',
      defaultAction: { allow: {} },
      visibilityConfig: {
        cloudWatchMetricsEnabled: true,
        metricName: 'poster-walls-editor-image-rate-limit',
        sampledRequestsEnabled: true,
      },
      rules: [{
        name: 'limit-image-requests-per-ip',
        priority: 0,
        action: { block: { customResponse: { responseCode: 429 } } },
        statement: {
          rateBasedStatement: {
            limit: IMAGE_REQUESTS_PER_5_MIN,
            evaluationWindowSec: 300,
            aggregateKeyType: 'IP',
            scopeDownStatement: {
              byteMatchStatement: {
                fieldToMatch: { uriPath: {} },
                positionalConstraint: 'STARTS_WITH',
                searchString: '/i/',
                textTransformations: [{ priority: 0, type: 'NONE' }],
              },
            },
          },
        },
        visibilityConfig: {
          cloudWatchMetricsEnabled: true,
          metricName: 'poster-walls-editor-image-requests-per-ip',
          sampledRequestsEnabled: true,
        },
      }],
    });
  }

  private noIndexHeaders(): cloudfront.ResponseHeadersPolicy {
    return new cloudfront.ResponseHeadersPolicy(this, 'NoIndexHeaders', {
      customHeadersBehavior: {
        customHeaders: [{ header: 'X-Robots-Tag', value: 'noindex, nofollow', override: true }],
      },
    });
  }
}
