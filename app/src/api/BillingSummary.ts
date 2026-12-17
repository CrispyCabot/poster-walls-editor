export interface BillingSummary {
  status: string;
  interval: 'day' | 'week' | 'month' | 'year' | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}
