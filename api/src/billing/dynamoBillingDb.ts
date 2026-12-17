import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { PROFILE, userPk } from '@pwe/shared';
import { docClient, tableName } from '../db/client.js';
import type { BillingDb } from './BillingDb.js';
import { isBillingRecord } from './entitlement.js';

export const dynamoBillingDb: BillingDb = {
  async getBilling(sub) {
    const result = await docClient().send(
      new GetCommand({
        TableName: tableName(),
        Key: { PK: userPk(sub), SK: PROFILE },
        ProjectionExpression: 'billing',
      }),
    );
    const billing: unknown = result.Item?.billing;
    return isBillingRecord(billing) ? billing : null;
  },

  async putBilling(sub, next, previous) {
    try {
      await docClient().send(
        new UpdateCommand({
          TableName: tableName(),
          Key: { PK: userPk(sub), SK: PROFILE },
          UpdateExpression: 'SET billing = :next',
          ...(previous === null
            ? { ConditionExpression: 'attribute_not_exists(billing)' }
            : {
                ConditionExpression: 'billing.subscriptionId = :sid AND billing.occurredAt = :at',
              }),
          ExpressionAttributeValues: {
            ':next': next,
            ...(previous === null ? {} : { ':sid': previous.subscriptionId, ':at': previous.occurredAt }),
          },
        }),
      );
      return true;
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) return false;
      throw err;
    }
  },
};
