export interface EnvironmentLimits {
  readonly apiRateLimit: number;
  readonly apiBurstLimit: number;
  readonly apiReservedConcurrency: number;
  readonly tableMaxReadRequestUnits: number;
  readonly tableMaxWriteRequestUnits: number;
  readonly accountPurgeReservedConcurrency: number;
  /** GET /account/export refuses accounts with more projects than this. */
  readonly exportMaxProjects: number;
  /** Largest export body; Lambda's response payload limit is 6 MB including JSON escaping. */
  readonly exportMaxBytes: number;
  /** Feedback messages one client address may send per hour. */
  readonly feedbackHourlyLimit: number;
  /** Feedback messages the whole app sends per day. */
  readonly feedbackDailyLimit: number;
}
