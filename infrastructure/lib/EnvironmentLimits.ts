export interface EnvironmentLimits {
  readonly apiRateLimit: number;
  readonly apiBurstLimit: number;
  readonly apiReservedConcurrency: number;
  readonly tableMaxReadRequestUnits: number;
  readonly tableMaxWriteRequestUnits: number;
  readonly accountPurgeReservedConcurrency: number;
}
