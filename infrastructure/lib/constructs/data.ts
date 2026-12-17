import { RemovalPolicy, Tags } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';

import type { EnvironmentLimits } from '../EnvironmentLimits.js';

export interface DataConstructProps {
  readonly limits: EnvironmentLimits;
  /** Production keeps its table and backups through a stack delete; dev's are disposable. */
  readonly isProduction: boolean;
}

/**
 * Single-table store. Every access pattern in the spec resolves from the
 * partition key, so there are no secondary indexes.
 */
export class DataConstruct extends Construct {
  readonly table: dynamodb.TableV2;

  constructor(scope: Construct, id: string, props: DataConstructProps) {
    super(scope, id);

    const maxThroughput = {
      maxReadRequestUnits: props.limits.tableMaxReadRequestUnits,
      maxWriteRequestUnits: props.limits.tableMaxWriteRequestUnits,
    };

    // The only stateful resource in the stack, and the one whose cost and
    // backup posture is worth being able to filter for on its own.
    Tags.of(this).add('component', 'data');

    this.table = new dynamodb.TableV2(this, 'Table', {
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(maxThroughput),
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: props.isProduction },
      removalPolicy: props.isProduction ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      timeToLiveAttribute: 'expiresAt',
      globalSecondaryIndexes: [
        {
          // Browsing public projects. SPARSE on purpose: only a public
          // project's META item carries GSI1PK, so private projects cost
          // nothing to store here and cannot leak into a browse query — the
          // index physically does not contain them.
          indexName: 'GSI1',
          partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
          sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
          projectionType: dynamodb.ProjectionType.ALL,
          ...maxThroughput,
        },
      ],
    });
  }
}
