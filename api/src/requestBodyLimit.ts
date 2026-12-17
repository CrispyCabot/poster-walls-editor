import { bodyLimit } from 'hono/body-limit';

export const MAX_REQUEST_BODY_BYTES = 256 * 1024;

export const requestBodyLimit = bodyLimit({
  maxSize: MAX_REQUEST_BODY_BYTES,
  onError: (c) => c.json({ error: { code: 'payload_too_large', message: 'Request body is too large' } }, 413),
});
