import { getConfig } from '../config.js';
import type { AccountExportFile } from './AccountExportFile.js';
import { apiErrorFrom } from './client.js';

const FILENAME = /filename="([^"]+)"/;

export async function fetchAccountExport(token: string): Promise<AccountExportFile> {
  const res = await fetch(`${getConfig().apiUrl}/account/export`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw await apiErrorFrom(res);
  return {
    blob: await res.blob(),
    filename: FILENAME.exec(res.headers.get('Content-Disposition')!)![1]!,
  };
}
