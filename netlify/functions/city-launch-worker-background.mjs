import { getStore } from '@netlify/blobs';
import { createCityLaunchWorker } from './city-launch.mjs';

export default createCityLaunchWorker({ getStoreImpl: getStore });
