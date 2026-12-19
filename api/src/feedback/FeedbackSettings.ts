export interface FeedbackSettings {
  /** Messages one client address may send per hour. */
  hourlyLimit: number;
  /** Messages the whole app sends per day. */
  dailyLimit: number;
}
