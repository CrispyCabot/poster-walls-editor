export const PLAN_NAMES = { free: 'Free', pro: 'Pro' } as const;

export function megabytes(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

export function countOf(used: number, allowed: number, noun: string): string {
  return `${used} of ${allowed} ${noun}`;
}
