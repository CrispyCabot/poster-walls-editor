import type { WallPhoto } from '@pwe/shared';
import { apiFetch } from './client.js';
import { megabytes } from './planLabels.js';
import type { SignedUpload } from './SignedUpload.js';

async function sendUpload(upload: SignedUpload['upload'], maxBytes: number, file: File): Promise<void> {
  if (file.size > maxBytes) {
    throw new Error(`Images can be up to ${megabytes(maxBytes)}.`);
  }
  const form = new FormData();
  for (const [name, value] of Object.entries(upload.fields)) form.append(name, value);
  form.append('file', file);
  const res = await fetch(upload.url, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`The upload was refused (${res.status}).`);
}

/**
 * Posts the original straight to S3 under a size-capped policy, then asks the
 * API to re-encode it. Resolves to the stored image key. `keep` lists the
 * images the open edit uses; the API deletes the project's other unsaved uploads.
 */
export async function uploadProjectImage(projectId: string, token: string, file: File, keep: string[]): Promise<string> {
  const { uploadId, upload, maxBytes } = await apiFetch<SignedUpload>(`/projects/${projectId}/images/upload-url`, token, {
    method: 'POST',
    body: JSON.stringify({ contentType: file.type, keep }),
  });
  await sendUpload(upload, maxBytes, file);
  const { imageKey } = await apiFetch<{ imageKey: string }>(`/projects/${projectId}/images`, token, {
    method: 'POST',
    body: JSON.stringify({ uploadId }),
  });
  return imageKey;
}

export async function uploadWallPhoto(projectId: string, wallId: string, token: string, file: File): Promise<WallPhoto> {
  const { uploadId, upload, maxBytes } = await apiFetch<SignedUpload>(
    `/projects/${projectId}/walls/${wallId}/photo/upload-url`,
    token,
    { method: 'POST', body: JSON.stringify({ contentType: file.type }) },
  );
  await sendUpload(upload, maxBytes, file);
  const { photo } = await apiFetch<{ photo: WallPhoto }>(`/projects/${projectId}/walls/${wallId}/photo`, token, {
    method: 'PUT',
    body: JSON.stringify({ uploadId }),
  });
  return photo;
}
