import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import type { ImageStore } from './ImageStore.js';
import { reencodeImage } from './reencode.js';

let client: S3Client | undefined;
const s3 = () => (client ??= new S3Client({}));

function bucket(): string {
  const name = process.env.IMAGES_BUCKET;
  if (name === undefined || name === '') throw new Error('IMAGES_BUCKET is not set');
  return name;
}

export const s3ImageStore: ImageStore = {
  async presignUpload(key, contentType, maxBytes) {
    return createPresignedPost(s3(), {
      Bucket: bucket(),
      Key: key,
      Conditions: [
        ['content-length-range', 1, maxBytes],
        ['eq', '$Content-Type', contentType],
      ],
      Fields: { 'Content-Type': contentType },
      Expires: 300,
    });
  },

  async read(key) {
    try {
      const result = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
      return result.Body === undefined ? null : await result.Body.transformToByteArray();
    } catch (err) {
      if (err instanceof NoSuchKey) return null;
      throw err;
    }
  },

  async write(key, body, contentType) {
    await s3().send(
      new PutObjectCommand({
        Bucket: bucket(),
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
  },

  async remove(key) {
    await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
  },

  reencode: reencodeImage,
};
