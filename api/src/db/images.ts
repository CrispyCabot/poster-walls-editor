import { DeleteCommand, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { IMAGE_SK_PREFIX, UPLOAD_SK_PREFIX, imageSk, uploadSk, userPk } from '@pwe/shared';
import type { ImageRecord } from '../images/ImageRecord.js';
import { docClient, tableName } from './client.js';

const HOUR_MS = 60 * 60 * 1000;

async function queryAll(pk: string, between: [string, string]): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  let start: Record<string, unknown> | undefined;
  do {
    const page = await docClient().send(
      new QueryCommand({
        TableName: tableName(),
        KeyConditionExpression: 'PK = :pk AND SK BETWEEN :from AND :to',
        ExpressionAttributeValues: { ':pk': pk, ':from': between[0], ':to': between[1] },
        ...(start === undefined ? {} : { ExclusiveStartKey: start }),
      }),
    );
    items.push(...(page.Items ?? []));
    start = page.LastEvaluatedKey;
  } while (start !== undefined);
  return items;
}

function toRecord(item: Record<string, unknown>): ImageRecord {
  return {
    imageId: String(item.imageId),
    imageKey: String(item.imageKey),
    projectId: String(item.projectId),
    bytes: Number(item.bytes),
    createdAt: String(item.createdAt),
  };
}

export async function listImages(ownerId: string): Promise<ImageRecord[]> {
  const items = await queryAll(userPk(ownerId), [IMAGE_SK_PREFIX, `${IMAGE_SK_PREFIX}￿`]);
  return items.map(toRecord);
}

export async function getImage(ownerId: string, imageId: string): Promise<ImageRecord | null> {
  const result = await docClient().send(
    new GetCommand({ TableName: tableName(), Key: { PK: userPk(ownerId), SK: imageSk(imageId) } }),
  );
  return result.Item === undefined ? null : toRecord(result.Item);
}

export async function putImage(ownerId: string, image: ImageRecord): Promise<void> {
  await docClient().send(
    new PutCommand({
      TableName: tableName(),
      Item: { PK: userPk(ownerId), SK: imageSk(image.imageId), ...image },
    }),
  );
}

export async function deleteImageRecord(ownerId: string, imageId: string): Promise<void> {
  await docClient().send(
    new DeleteCommand({ TableName: tableName(), Key: { PK: userPk(ownerId), SK: imageSk(imageId) } }),
  );
}

export async function countUploadsSince(ownerId: string, since: Date): Promise<number> {
  const items = await queryAll(userPk(ownerId), [
    `${UPLOAD_SK_PREFIX}${since.toISOString()}`,
    `${UPLOAD_SK_PREFIX}￿`,
  ]);
  return items.length;
}

export async function recordUpload(ownerId: string, uploadId: string, at: Date): Promise<void> {
  await docClient().send(
    new PutCommand({
      TableName: tableName(),
      Item: {
        PK: userPk(ownerId),
        SK: uploadSk(at.toISOString(), uploadId),
        expiresAt: Math.floor((at.getTime() + 2 * HOUR_MS) / 1000),
      },
    }),
  );
}
