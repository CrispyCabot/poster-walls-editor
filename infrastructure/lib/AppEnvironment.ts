import type { EnvironmentLimits } from './EnvironmentLimits.js';

export interface AppEnvironment {
  /** Also the `environment` tag. */
  readonly name: 'prd' | 'dev';
  readonly stackName: string;
  /** Prefix for named resources and SSM parameters, so the two environments never share one. */
  readonly resourcePrefix: string;
  readonly domainName: string;
  readonly limits: EnvironmentLimits;
}
