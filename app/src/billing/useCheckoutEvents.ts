import { useEffect, useState } from 'react';
import { onPaddleEvent } from './loadPaddle.js';
import type { PaddleCheckoutData } from './PaddleCheckoutData.js';

const SUMMARY_EVENTS = new Set([
  'checkout.loaded',
  'checkout.updated',
  'checkout.items.updated',
  'checkout.customer.created',
  'checkout.customer.updated',
  'checkout.customer.removed',
  'checkout.discount.applied',
  'checkout.discount.removed',
]);

/** The latest order Paddle reports (it changes as tax is worked out from the customer's country) and whether payment went through. */
export function useCheckoutEvents(): { data: PaddleCheckoutData | null; completed: boolean } {
  const [data, setData] = useState<PaddleCheckoutData | null>(null);
  const [completed, setCompleted] = useState(false);

  useEffect(
    () =>
      onPaddleEvent((event) => {
        if (event.name === 'checkout.completed') setCompleted(true);
        if (event.name !== undefined && SUMMARY_EVENTS.has(event.name) && event.data !== undefined) setData(event.data);
      }),
    [],
  );

  return { data, completed };
}
