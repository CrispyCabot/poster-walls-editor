import { createHmac, timingSafeEqual } from 'node:crypto';

export const SIGNATURE_MAX_AGE_SECONDS = 300;

/** Paddle-Signature is `ts=<unix seconds>;h1=<hex hmac>`, with several h1 values while a secret rotates. */
export function verifyPaddleSignature(
  header: string | undefined,
  rawBody: string,
  secret: string,
  now: Date,
): boolean {
  if (header === undefined || secret === '') return false;
  let ts: string | undefined;
  const signatures: string[] = [];
  for (const part of header.split(';')) {
    const [key, value] = part.split('=', 2).map((s) => s.trim());
    if (key === 'ts') ts = value;
    else if (key === 'h1' && value !== undefined) signatures.push(value);
  }
  if (ts === undefined || !/^\d+$/.test(ts) || signatures.length === 0) return false;
  if (Math.abs(now.getTime() / 1000 - Number(ts)) > SIGNATURE_MAX_AGE_SECONDS) return false;

  const expected = createHmac('sha256', secret).update(`${ts}:${rawBody}`).digest();
  return signatures.some((sig) => {
    if (!/^[0-9a-f]+$/i.test(sig)) return false;
    const given = Buffer.from(sig, 'hex');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
