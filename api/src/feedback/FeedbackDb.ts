export interface FeedbackDb {
  countAddressSince: (addressHash: string, since: Date) => Promise<number>;
  countAllSince: (since: Date) => Promise<number>;
  record: (addressHash: string, at: Date) => Promise<void>;
}
