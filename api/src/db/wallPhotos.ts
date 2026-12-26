import { DeleteCommand, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { WALL_PHOTO_SK_PREFIX, type WallPhoto, projectPk, wallPhotoSk } from '@pwe/shared';
import type { WallPhotoRecord } from '../wallPhotos/WallPhotoRecord.js';
import { docClient, tableName } from './client.js';

export function toWallPhotoRecord(item: Record<string, unknown>): WallPhotoRecord {
  return {
    wallId: String(item.wallId),
    imageKey: String(item.imageKey),
    bytes: Number(item.bytes),
    uploadedAt: String(item.uploadedAt),
  };
}

export function toWallPhoto({ imageKey, uploadedAt }: WallPhotoRecord): WallPhoto {
  return { imageKey, uploadedAt };
}

/** Callers check project ownership first; these address the project partition directly. */
export async function getWallPhoto(projectId: string, wallId: string): Promise<WallPhotoRecord | null> {
  const result = await docClient().send(
    new GetCommand({ TableName: tableName(), Key: { PK: projectPk(projectId), SK: wallPhotoSk(wallId) } }),
  );
  return result.Item === undefined ? null : toWallPhotoRecord(result.Item);
}

export async function putWallPhoto(projectId: string, photo: WallPhotoRecord): Promise<void> {
  await docClient().send(
    new PutCommand({
      TableName: tableName(),
      Item: { PK: projectPk(projectId), SK: wallPhotoSk(photo.wallId), ...photo },
    }),
  );
}

export async function deleteWallPhoto(projectId: string, wallId: string): Promise<void> {
  await docClient().send(
    new DeleteCommand({ TableName: tableName(), Key: { PK: projectPk(projectId), SK: wallPhotoSk(wallId) } }),
  );
}

export async function listWallPhotos(projectId: string): Promise<WallPhotoRecord[]> {
  const result = await docClient().send(
    new QueryCommand({
      TableName: tableName(),
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
      ExpressionAttributeValues: { ':pk': projectPk(projectId), ':sk': WALL_PHOTO_SK_PREFIX },
    }),
  );
  return (result.Items ?? []).map(toWallPhotoRecord);
}
