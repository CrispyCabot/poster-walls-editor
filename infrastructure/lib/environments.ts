import type { AppEnvironment } from './AppEnvironment.js';
import { PROJECT_TAG } from './tags.js';

/** Production owns this zone; dev adds its records to it so a registrar change never touches dev. */
export const HOSTED_ZONE_NAME = 'poster-editor.chrisbridewell.dev';
export const HOSTED_ZONE_ID_PARAMETER = `/${PROJECT_TAG}/dns/hosted-zone-id`;

export const PRODUCTION: AppEnvironment = {
  name: 'prd',
  stackName: 'PosterWalls',
  resourcePrefix: PROJECT_TAG,
  domainName: HOSTED_ZONE_NAME,
  limits: {
    apiRateLimit: 50,
    apiBurstLimit: 100,
    apiReservedConcurrency: 10,
    tableMaxReadRequestUnits: 1000,
    tableMaxWriteRequestUnits: 500,
    accountPurgeReservedConcurrency: 2,
    exportMaxProjects: 100,
    exportMaxBytes: 4_000_000,
    feedbackHourlyLimit: 5,
    feedbackDailyLimit: 100,
  },
};

export const DEV: AppEnvironment = {
  name: 'dev',
  stackName: 'PosterWallsDev',
  resourcePrefix: `${PROJECT_TAG}-dev`,
  domainName: `dev.${HOSTED_ZONE_NAME}`,
  limits: {
    apiRateLimit: 5,
    apiBurstLimit: 10,
    apiReservedConcurrency: 2,
    tableMaxReadRequestUnits: 100,
    tableMaxWriteRequestUnits: 50,
    accountPurgeReservedConcurrency: 1,
    exportMaxProjects: 25,
    exportMaxBytes: 4_000_000,
    feedbackHourlyLimit: 5,
    feedbackDailyLimit: 20,
  },
};
