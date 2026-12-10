import { getConfig } from '../config.js';
import { ApiError } from './client.js';

/** A wall drawn with its artwork as a JPEG, for the color dimensions printout. */
export async function fetchWallPicture(projectId: string, wallId: string, token: string): Promise<Uint8Array> {
  const res = await fetch(`${getConfig().apiUrl}/projects/${projectId}/walls/${wallId}/picture`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new ApiError(res.status, 'request_failed', `Could not draw a wall in color (status ${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}
