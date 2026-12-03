import { ApiError, apiFetch } from './client.js';

const FALLBACK_MESSAGE = "Your account couldn't be deleted right now. Try again in a few minutes.";

export async function deleteAccount(token: string): Promise<void> {
  try {
    await apiFetch<void>('/account', token, { method: 'DELETE' });
  } catch (err) {
    throw new Error(err instanceof ApiError && err.code !== 'request_failed' ? err.message : FALLBACK_MESSAGE);
  }
}
