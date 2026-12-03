import assert from 'node:assert/strict';
import { createCityLaunchHandler, createCityLaunchWorker, normalizeCityName } from '../netlify/functions/city-launch.mjs';

const secret = 'test-secret-'.padEnd(48, 'x');
const cityId = '20fd779c-9475-4e31-b3d0-d31a05e1ca9b';
const eventId = '61dd1e7a-7aa4-402c-9e03-8a08be2682bd';
const city = { eventId, cityId, cityCode: 'ABUJA', cityName: 'Abuja (FCT)' };
const request = (body, authorization = `Bearer ${secret}`) => new Request('https://waitlist.test/.netlify/functions/city-launch', {
  method: 'POST',
  headers: { authorization, 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

assert.equal(normalizeCityName('Abuja (FCT), Nigeria'), 'abuja');
assert.equal(normalizeCityName('Port-Harcourt State'), 'portharcourt');

const events = new Map();
const queueStore = {
  get: async key => events.get(key) ?? null,
  setJSON: async (key, value) => events.set(key, structuredClone(value)),
};
const workerCalls = [];
const queue = createCityLaunchHandler({
  getStoreImpl: () => queueStore,
  fetchImpl: async (url, init) => { workerCalls.push({ url: String(url), init }); return new Response('', { status: 202 }); },
  env: { CITY_LAUNCH_WEBHOOK_SECRET: secret, URL: 'https://waitlist.test' },
});
assert.equal((await queue(request(city))).status, 202);
assert.equal(events.get(`city:${cityId}`).status, 'PENDING');
assert.match(workerCalls[0].url, /\/\.netlify\/functions\/city-launch-worker$/);
assert.equal((await queue(request(city, 'Bearer invalid'))).status, 401);
events.set(`city:${cityId}`, { ...city, status: 'DONE' });
const alreadyDone = await queue(request(city));
assert.equal(alreadyDone.status, 202);
assert.equal((await alreadyDone.json()).alreadyProcessed, true);
assert.equal(workerCalls.length, 1);

const submissions = new Map([
  ['rider', { name: 'Rider One', email: 'rider@example.com', city: 'Abuja', consent: 'Yes', waitlist: 'Customer' }],
  ['partner', { name: 'Partner One', email: 'partner@example.com', city: 'Abuja FCT', consent: 'Yes', waitlist: 'Partner' }],
  ['other-city', { name: 'Other User', email: 'other@example.com', city: 'Lagos', consent: 'Yes', waitlist: 'Customer' }],
  ['no-consent', { name: 'No Consent', email: 'no@example.com', city: 'Abuja', consent: 'No', waitlist: 'Customer' }],
  ['unsubscribed', { name: 'Unsubscribed', email: 'unsub@example.com', city: 'Abuja', consent: 'Yes', waitlist: 'Customer' }],
]);
const stores = {
  'city-launch-events': new Map([[`city:${cityId}`, { ...city, status: 'PENDING', attempts: 0 }]]),
  'waitlist-submissions': submissions,
};
const getStoreImpl = ({ name }) => {
  const data = stores[name];
  return {
    get: async key => data.get(key) ?? null,
    setJSON: async (key, value) => data.set(key, structuredClone(value)),
    list: async function* () { yield { blobs: [...data.keys()].map(key => ({ key })) }; },
  };
};
const sent = [];
const fetchImpl = async (url, init) => {
  const path = new URL(url).pathname;
  if (path.includes('/contacts/')) {
    const email = decodeURIComponent(path.split('/').at(-1));
    return new Response(JSON.stringify({
      email,
      emailBlacklisted: email === 'unsub@example.com',
      listIds: [8],
    }), { status: 200 });
  }
  if (path.endsWith('/smtp/email')) {
    sent.push(JSON.parse(init.body));
    return new Response('{}', { status: 201 });
  }
  throw new Error(`Unexpected request ${path}`);
};
const worker = createCityLaunchWorker({
  getStoreImpl,
  fetchImpl,
  env: { CITY_LAUNCH_WEBHOOK_SECRET: secret, BREVO_API_KEY: 'test-key', BREVO_LIST_ID: '8', EMAIL_FROM: 'hello@example.com' },
  sleep: async () => {},
});
const workerRequest = () => new Request('https://waitlist.test/.netlify/functions/city-launch-worker', {
  method: 'POST',
  headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
  body: JSON.stringify({ cityId }),
});
const result = await worker(workerRequest());
assert.equal(result.status, 200);
assert.equal(sent.length, 2, 'both opted-in customer and partner waitlist contacts in this city are emailed');
assert(sent.some(email => email.subject === 'RYDO is now live in Abuja (FCT)'));
assert(sent.some(email => email.textContent.includes('apply or sign in')));
assert.equal(submissions.get('rider').cityLaunchEmails[cityId].status, 'SENT');
assert.equal(submissions.get('partner').cityLaunchEmails[cityId].status, 'SENT');
assert.equal((await worker(workerRequest()).then(response => response.json())).sent, 0, 'completed city launches are idempotent');
assert.equal(sent.length, 2);

const failedEvent = { ...city, status: 'PENDING', attempts: 0 };
const retryEvents = new Map([[`city:${cityId}`, failedEvent]]);
const retrySubmission = new Map([['retry', {
  name: 'Retry User', email: 'retry@example.com', city: 'Abuja', consent: 'Yes', waitlist: 'Customer',
}]]);
const retryStore = ({ name }) => {
  const data = name === 'city-launch-events' ? retryEvents : retrySubmission;
  return {
    get: async key => data.get(key) ?? null,
    setJSON: async (key, value) => data.set(key, structuredClone(value)),
    list: async function* () { yield { blobs: [...data.keys()].map(key => ({ key })) }; },
  };
};
let lookupAttempts = 0;
const retryWorker = createCityLaunchWorker({
  getStoreImpl: retryStore,
  fetchImpl: async () => { lookupAttempts++; return new Response('{}', { status: 503 }); },
  env: { CITY_LAUNCH_WEBHOOK_SECRET: secret, BREVO_API_KEY: 'test-key' },
  sleep: async () => {},
});
const originalConsoleError = console.error;
console.error = () => {};
try {
  await assert.rejects(retryWorker(workerRequest()), /delivery failed for 1 waitlist recipient/);
} finally {
  console.error = originalConsoleError;
}
assert.equal(lookupAttempts, 3, 'transient Brevo errors are retried');
assert.equal(retryEvents.get(`city:${cityId}`).status, 'FAILED');
assert.equal(retrySubmission.get('retry').cityLaunchEmails[cityId].status, 'FAILED');

console.log('City launch emails passed: signed queue, HTTPS worker handoff, city normalization, consent/list suppression, customer and partner copy, idempotency, and retry behavior.');
