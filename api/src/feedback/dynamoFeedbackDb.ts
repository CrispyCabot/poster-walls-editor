import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { FEEDBACK_ALL_PK, feedbackAddressPk } from '@pwe/shared';
import { randomUUID } from 'node:crypto';
import { docClient, tableName } from '../db/client.js';
import type { FeedbackDb } from './FeedbackDb.js';

const DAY_MS = 24 * 60 * 60 * 1000;

async function countSince(pk: string, since: Date): Promise<number> {
  let count = 0;
  let start: Record<string, unknown> | undefined;
  do {
    const page = await docClient().send(
      new QueryCommand({
        TableName: tableName(),
        KeyConditionExpression: 'PK = :pk AND SK >= :since',
        ExpressionAttributeValues: { ':pk': pk, ':since': since.toISOString() },
        Select: 'COUNT',
        ...(start === undefined ? {} : { ExclusiveStartKey: start }),
      }),
    );
    count += page.Count ?? 0;
    start = page.LastEvaluatedKey;
  } while (start !== undefined);
  return count;
}

export const dynamoFeedbackDb: FeedbackDb = {
  countAddressSince: (addressHash, since) => countSince(feedbackAddressPk(addressHash), since),
  countAllSince: (since) => countSince(FEEDBACK_ALL_PK, since),
  record: async (addressHash, at) => {
    const sk = `${at.toISOString()}#${randomUUID()}`;
    const expiresAt = Math.floor((at.getTime() + DAY_MS) / 1000);
    await Promise.all(
      [feedbackAddressPk(addressHash), FEEDBACK_ALL_PK].map((pk) =>
        docClient().send(new PutCommand({ TableName: tableName(), Item: { PK: pk, SK: sk, expiresAt } })),
      ),
    );
  },
};
