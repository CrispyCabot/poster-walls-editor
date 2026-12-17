import { DeleteCommand, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import {
  META,
  POSTER_SK_PREFIX,
  type Placement,
  type Poster,
  layoutSk,
  posterSk,
  toShape,
  projectPk,
} from '@pwe/shared';
import { docClient, tableName } from './client.js';

/** Every mutation checks this first, so ids cannot be guessed into. */
async function ownsProject(projectId: string, ownerId: string): Promise<boolean> {
  const result = await docClient().send(
    new GetCommand({
      TableName: tableName(),
      Key: { PK: projectPk(projectId), SK: META },
    }),
  );
  return result.Item !== undefined && result.Item.ownerId === ownerId;
}

/** Poster entered into a project's pool. */
export async function addPoster(
  projectId: string,
  ownerId: string,
  input: Omit<Poster, 'id'>,
): Promise<Poster | null> {
  if (!(await ownsProject(projectId, ownerId))) return null;

  const poster: Poster = { id: crypto.randomUUID(), ...input };

  await docClient().send(
    new PutCommand({
      TableName: tableName(),
      Item: { PK: projectPk(projectId), SK: posterSk(poster.id), ...poster },
    }),
  );

  return poster;
}

export async function listPosters(
  projectId: string,
  ownerId: string,
): Promise<Poster[] | null> {
  if (!(await ownsProject(projectId, ownerId))) return null;

  const result = await docClient().send(
    new QueryCommand({
      TableName: tableName(),
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
      ExpressionAttributeValues: {
        ':pk': projectPk(projectId),
        ':sk': POSTER_SK_PREFIX,
      },
    }),
  );

  return (result.Items ?? []).map(toPoster);
}

export function toPoster(item: Record<string, unknown>): Poster {
  return {
    id: String(item.id),
    name: String(item.name),
    widthIn: Number(item.widthIn),
    heightIn: Number(item.heightIn),
    frameWidthIn: Number(item.frameWidthIn),
    frameColor: String(item.frameColor),
    shape: toShape(item.shape),
    ...(item.imageKey === undefined ? {} : { imageKey: String(item.imageKey) }),
  };
}

export async function removePoster(
  projectId: string,
  ownerId: string,
  posterId: string,
): Promise<boolean> {
  if (!(await ownsProject(projectId, ownerId))) return false;

  await docClient().send(
    new DeleteCommand({
      TableName: tableName(),
      Key: { PK: projectPk(projectId), SK: posterSk(posterId) },
    }),
  );

  return true;
}

/**
 * Placements for one wall. Stored as a single layout item so that named layout
 * variants can be added later without moving the data — the sort key already
 * carries a layout id, which is `default` until variants exist.
 */
export const DEFAULT_LAYOUT = 'default';

export async function getPlacements(
  projectId: string,
  ownerId: string,
  wallId: string,
): Promise<Placement[] | null> {
  if (!(await ownsProject(projectId, ownerId))) return null;

  const result = await docClient().send(
    new GetCommand({
      TableName: tableName(),
      Key: { PK: projectPk(projectId), SK: layoutSk(wallId, DEFAULT_LAYOUT) },
    }),
  );

  return (result.Item?.placements ?? []) as Placement[];
}

export async function putPlacements(
  projectId: string,
  ownerId: string,
  wallId: string,
  placements: Placement[],
): Promise<Placement[] | null> {
  if (!(await ownsProject(projectId, ownerId))) return null;

  await docClient().send(
    new PutCommand({
      TableName: tableName(),
      Item: {
        PK: projectPk(projectId),
        SK: layoutSk(wallId, DEFAULT_LAYOUT),
        wallId,
        layoutId: DEFAULT_LAYOUT,
        placements,
      },
    }),
  );

  return placements;
}

/** Replaces a poster in place, keeping its id so placements stay valid. */
export async function updatePoster(
  projectId: string,
  ownerId: string,
  posterId: string,
  input: Omit<Poster, 'id'>,
): Promise<Poster | null> {
  if (!(await ownsProject(projectId, ownerId))) return null;

  const poster: Poster = { id: posterId, ...input };

  await docClient().send(
    new PutCommand({
      TableName: tableName(),
      Item: { PK: projectPk(projectId), SK: posterSk(posterId), ...poster },
    }),
  );

  return poster;
}
