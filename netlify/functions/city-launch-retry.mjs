import { createCityLaunchRetry } from './city-launch.mjs';

/** Every 15 minutes: restart city-launch emails that failed, stalled or never started (with backoff). */
export default createCityLaunchRetry();

export const config = { schedule: '*/15 * * * *' };
