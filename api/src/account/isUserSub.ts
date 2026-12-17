const SUB_PATTERN = /^[0-9a-f-]{36}$/i;

export function isUserSub(value: unknown): value is string {
  return typeof value === 'string' && SUB_PATTERN.test(value);
}
