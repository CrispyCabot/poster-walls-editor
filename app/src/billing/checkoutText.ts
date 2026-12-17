import type { PaddleBillingCycle } from './PaddleBillingCycle.js';

export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
}

export function everyCycle(cycle: PaddleBillingCycle): string {
  return cycle.frequency === 1 ? `every ${cycle.interval}` : `every ${cycle.frequency} ${cycle.interval}s`;
}
