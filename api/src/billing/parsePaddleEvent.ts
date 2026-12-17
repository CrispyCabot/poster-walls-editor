import { z } from 'zod';
import type { SubscriptionEvent } from './SubscriptionEvent.js';

const EventSchema = z.object({
  event_type: z.string(),
  occurred_at: z.string(),
  data: z.object({
    id: z.string(),
    status: z.string(),
    customer_id: z.string(),
    custom_data: z.record(z.string(), z.unknown()).nullish(),
    items: z.array(z.object({ price: z.object({ product_id: z.string() }).nullish() })).default([]),
    billing_cycle: z.object({ interval: z.enum(['day', 'week', 'month', 'year']) }).nullish(),
    current_billing_period: z.object({ ends_at: z.string() }).nullish(),
    scheduled_change: z.object({ action: z.string() }).nullish(),
  }),
});

/** Null for anything that is not a subscription event. */
export function parsePaddleEvent(payload: unknown): SubscriptionEvent | null {
  const type = (payload as { event_type?: unknown } | null)?.event_type;
  if (typeof type !== 'string' || !type.startsWith('subscription.')) return null;

  const event = EventSchema.parse(payload);
  const { data } = event;
  const userId = data.custom_data?.userId;
  return {
    eventType: event.event_type,
    userId: typeof userId === 'string' && userId !== '' ? userId : null,
    productIds: data.items.flatMap((item) => (item.price ? [item.price.product_id] : [])),
    record: {
      provider: 'paddle',
      subscriptionId: data.id,
      customerId: data.customer_id,
      status: data.status,
      interval: data.billing_cycle?.interval ?? null,
      currentPeriodEnd: data.current_billing_period?.ends_at ?? null,
      cancelAtPeriodEnd: data.scheduled_change?.action === 'cancel',
      occurredAt: event.occurred_at,
    },
  };
}
