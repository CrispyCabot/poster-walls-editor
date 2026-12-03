import {
  DeleteObjectsCommand,
  ListObjectVersionsCommand,
  S3Client,
  type ObjectIdentifier,
} from '@aws-sdk/client-s3';
import { BatchWriteCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { META, POSTER_SK_PREFIX, PROJECT_SK_PREFIX, projectPk, userPk } from '@pwe/shared';
import { docClient, tableName } from '../db/client.js';
import { imageFile } from '../limits/guard.js';
import type { PurgeSummary } from './PurgeSummary.js';

type Item = Record<string, unknown>;

const BATCH_WRITE_MAX = 25;
const BATCH_WRITE_ATTEMPTS = 5;
const LEGACY_IMAGE_KEY = /^[0-9a-f-]{36}\.[a-z0-9]+$/i;

let s3Client: S3Client | undefined;
const s3 = () => (s3Client ??= new S3Client({}));

function bucket(): string {
  const name = process.env.IMAGES_BUCKET;
  if (name === undefined || name === '') throw new Error('IMAGES_BUCKET is not set');
  return name;
}

async function queryPartition(pk: string): Promise<Item[]> {
  const items: Item[] = [];
  let start: Item | undefined;
  do {
    const page = await docClient().send(
      new QueryCommand({
        TableName: tableName(),
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': pk },
        ...(start === undefined ? {} : { ExclusiveStartKey: start }),
      }),
    );
    items.push(...(page.Items ?? []));
    start = page.LastEvaluatedKey;
  } while (start !== undefined);
  return items;
}

async function deleteItems(items: Item[]): Promise<void> {
  for (let i = 0; i < items.length; i += BATCH_WRITE_MAX) {
    let pending = items
      .slice(i, i + BATCH_WRITE_MAX)
      .map((item) => ({ DeleteRequest: { Key: { PK: item.PK, SK: item.SK } } }));
    for (let attempt = 1; pending.length > 0; attempt++) {
      if (attempt > BATCH_WRITE_ATTEMPTS) throw new Error(`${pending.length} items left undeleted after retries`);
      const result = await docClient().send(
        new BatchWriteCommand({ RequestItems: { [tableName()]: pending } }),
      );
      pending = (result.UnprocessedItems?.[tableName()] ?? []) as typeof pending;
      if (pending.length > 0) await new Promise((resolve) => setTimeout(resolve, 100 * 2 ** attempt));
    }
  }
}

/** Every version and delete marker, so nothing lingers in the bucket's undo window. */
async function listVersions(prefix: string): Promise<ObjectIdentifier[]> {
  const found: ObjectIdentifier[] = [];
  let keyMarker: string | undefined;
  let versionMarker: string | undefined;
  do {
    const page = await s3().send(
      new ListObjectVersionsCommand({
        Bucket: bucket(),
        Prefix: prefix,
        KeyMarker: keyMarker,
        VersionIdMarker: versionMarker,
      }),
    );
    for (const v of [...(page.Versions ?? []), ...(page.DeleteMarkers ?? [])]) {
      if (v.Key !== undefined) found.push({ Key: v.Key, VersionId: v.VersionId });
    }
    keyMarker = page.IsTruncated === true ? page.NextKeyMarker : undefined;
    versionMarker = page.IsTruncated === true ? page.NextVersionIdMarker : undefined;
  } while (keyMarker !== undefined);
  return found;
}

async function deleteObjects(objects: ObjectIdentifier[]): Promise<void> {
  for (let i = 0; i < objects.length; i += 1000) {
    const result = await s3().send(
      new DeleteObjectsCommand({
        Bucket: bucket(),
        Delete: { Objects: objects.slice(i, i + 1000), Quiet: true },
      }),
    );
    if ((result.Errors ?? []).length > 0) {
      throw new Error(`could not delete ${result.Errors!.length} image objects: ${result.Errors![0]?.Code}`);
    }
  }
}

async function purgeImages(prefix: string, exactKey?: string): Promise<number> {
  const versions = (await listVersions(prefix)).filter((v) => exactKey === undefined || v.Key === exactKey);
  await deleteObjects(versions);
  return versions.length;
}

/**
 * Removes everything the user owns. A project's META item goes last, so a
 * failed run leaves the project findable and the next run finishes it.
 */
export async function purgeAccount(sub: string): Promise<PurgeSummary> {
  const summary: PurgeSummary = { projects: 0, items: 0, objects: 0 };

  const projectIds = (await queryPartition(userPk(sub)))
    .filter((item) => String(item.SK).startsWith(PROJECT_SK_PREFIX))
    .map((item) => String(item.SK).slice(PROJECT_SK_PREFIX.length));

  for (const projectId of projectIds) {
    const items = await queryPartition(projectPk(projectId));
    const meta = items.find((item) => item.SK === META);
    if (meta === undefined || meta.ownerId !== sub) continue;

    // Pre-limits uploads live at i/<uuid>.<ext>; only this user's posters point at them.
    const legacyKeys = new Set(
      items
        .filter((item) => String(item.SK).startsWith(POSTER_SK_PREFIX) && typeof item.imageKey === 'string')
        .map((item) => String(item.imageKey))
        .filter((key) => LEGACY_IMAGE_KEY.test(key)),
    );
    for (const key of legacyKeys) summary.objects += await purgeImages(imageFile(key), imageFile(key));

    await deleteItems(items.filter((item) => item !== meta));
    await deleteItems([meta]);
    summary.projects += 1;
    summary.items += items.length;
  }

  summary.objects += await purgeImages(imageFile(`uploads/${sub}/`));
  summary.objects += await purgeImages(`incoming/${sub}/`);

  const userItems = await queryPartition(userPk(sub));
  await deleteItems(userItems);
  summary.items += userItems.length;

  return summary;
}
