import assert from 'node:assert/strict';
import { CITY_LAUNCH_MAX_ATTEMPTS, cityLaunchRetryDue, createCityLaunchHandler, createCityLaunchRetry, createCityLaunchWorker, normalizeCityName, unsubscribeToken } from '../netlify/functions/city-launch.mjs';
import { createUnsubscribeHandler } from '../netlify/functions/unsubscribe.mjs';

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
assert.match(workerCalls[0].url, /\/\.netlify\/functions\/city-launch-worker-background$/);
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
  env: { CITY_LAUNCH_WEBHOOK_SECRET: secret, BREVO_API_KEY: 'test-key', BREVO_LIST_ID: '8', EMAIL_FROM: 'hello@example.com', URL: 'https://waitlist.test' },
  sleep: async () => {},
});
const workerRequest = () => new Request('https://waitlist.test/.netlify/functions/city-launch-worker-background', {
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
// Every launch email carries a signed unsubscribe link in the body and the List-Unsubscribe headers.
for (const email of sent) {
  const link = email.headers['List-Unsubscribe'].slice(1, -1);
  assert.equal(email.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert(email.htmlContent.includes('Unsubscribe') && email.textContent.includes(link), 'unsubscribe link is visible in the email');
  const url = new URL(link);
  assert.equal(url.pathname, '/.netlify/functions/unsubscribe');
  assert.equal(url.searchParams.get('t'), unsubscribeToken({ CITY_LAUNCH_WEBHOOK_SECRET: secret }, email.to[0].email));
}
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
  env: { CITY_LAUNCH_WEBHOOK_SECRET: secret, BREVO_API_KEY: 'test-key', URL: 'https://waitlist.test' },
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

// Unsubscribe: GET only confirms, POST unsubscribes; a changed link is refused.
const unsubscribeEnv = { CITY_LAUNCH_WEBHOOK_SECRET: secret, BREVO_API_KEY: 'test-key', BREVO_LIST_ID: '8', URL: 'https://waitlist.test' };
const unsubscribeStore = new Map([['rider@example.com', { name: 'Rider One', email: 'rider@example.com', city: 'Abuja', consent: 'Yes' }]]);
const removed = [];
const unsubscribe = createUnsubscribeHandler({
  getStoreImpl: () => ({ get: async key => unsubscribeStore.get(key) ?? null, setJSON: async (key, value) => unsubscribeStore.set(key, structuredClone(value)) }),
  fetchImpl: async (url, init) => { removed.push({ url: String(url), body: JSON.parse(init.body) }); return new Response('{}', { status: 201 }); },
  env: unsubscribeEnv,
});
const riderLink = new URL(sent.find(email => email.to[0].email === 'rider@example.com').headers['List-Unsubscribe'].slice(1, -1));
const confirm = await unsubscribe(new Request(riderLink));
assert.equal(confirm.status, 200);
assert.match(await confirm.text(), /<form method="post"/);
assert.equal(unsubscribeStore.get('rider@example.com').consent, 'Yes', 'opening the link alone does not unsubscribe');
const tampered = new URL(riderLink); tampered.searchParams.set('e', Buffer.from('other@example.com').toString('base64url'));
assert.equal((await unsubscribe(new Request(tampered, { method: 'POST' }))).status, 400);
const done = await unsubscribe(new Request(riderLink, { method: 'POST', body: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' } }));
assert.equal(done.status, 200);
assert.equal(unsubscribeStore.get('rider@example.com').consent, 'No');
assert.deepEqual(removed, [{ url: 'https://api.brevo.com/v3/contacts/lists/8/contacts/remove', body: { emails: ['rider@example.com'] } }]);

// A recipient another run is still sending is not "done": the launch ends FAILED (retried), never DONE.
const busyEvents = new Map([[`city:${cityId}`, { ...city, status: 'PENDING', attempts: 0 }]]);
const busySubmissions = new Map([['busy@example.com', { name: 'Busy', email: 'busy@example.com', city: 'Abuja', consent: 'Yes', cityLaunchEmails: { [cityId]: { status: 'SENDING', startedAt: new Date().toISOString() } } }]]);
const busyWorker = createCityLaunchWorker({
  getStoreImpl: ({ name }) => { const data = name === 'city-launch-events' ? busyEvents : busySubmissions; return { get: async key => data.get(key) ?? null, setJSON: async (key, value) => data.set(key, structuredClone(value)), list: async function* () { yield { blobs: [...data.keys()].map(key => ({ key })) }; } }; },
  fetchImpl: async () => { throw new Error('must not send'); },
  env: { CITY_LAUNCH_WEBHOOK_SECRET: secret, BREVO_API_KEY: 'test-key', URL: 'https://waitlist.test' },
  sleep: async () => {},
});
console.error = () => {};
try { await assert.rejects(busyWorker(workerRequest())); } finally { console.error = originalConsoleError; }
assert.equal(busyEvents.get(`city:${cityId}`).status, 'FAILED');

// Retry sweep: due launches restart the worker with backoff; it gives up after the limit.
const t = Date.parse('2026-12-03T12:00:00Z');
const minutesAgo = minutes => new Date(t - minutes * 60_000).toISOString();
assert.equal(cityLaunchRetryDue({ status: 'FAILED', attempts: 1, lastAttemptAt: minutesAgo(10) }, t), false);
assert.equal(cityLaunchRetryDue({ status: 'FAILED', attempts: 1, lastAttemptAt: minutesAgo(16) }, t), true);
assert.equal(cityLaunchRetryDue({ status: 'FAILED', attempts: 3, lastAttemptAt: minutesAgo(50) }, t), false, 'third failure waits an hour');
assert.equal(cityLaunchRetryDue({ status: 'PROCESSING', attempts: 1, leaseUntil: minutesAgo(1) }, t), true, 'a worker that died is restarted');
assert.equal(cityLaunchRetryDue({ status: 'PROCESSING', attempts: 1, leaseUntil: minutesAgo(-5) }, t), false);
assert.equal(cityLaunchRetryDue({ status: 'PENDING', attempts: 0, createdAt: minutesAgo(11) }, t), true, 'a worker that never started is started');
assert.equal(cityLaunchRetryDue({ status: 'DONE', attempts: 1 }, t), false);
const sweepEvents = new Map([
  ['city:a', { cityId, cityCode: 'ABUJA', status: 'FAILED', attempts: 1, lastAttemptAt: minutesAgo(20) }],
  ['city:b', { cityId, cityCode: 'LAGOS', status: 'DONE', attempts: 1 }],
  ['city:c', { cityId, cityCode: 'KANO', status: 'FAILED', attempts: CITY_LAUNCH_MAX_ATTEMPTS, lastAttemptAt: minutesAgo(600) }],
]);
const sweepCalls = [];
const sweep = createCityLaunchRetry({
  getStoreImpl: () => ({ get: async key => sweepEvents.get(key) ?? null, setJSON: async (key, value) => sweepEvents.set(key, structuredClone(value)), list: async function* () { yield { blobs: [...sweepEvents.keys()].map(key => ({ key })) }; } }),
  fetchImpl: async (url, init) => { sweepCalls.push({ url: String(url), auth: init.headers.authorization }); return new Response('', { status: 202 }); },
  env: { CITY_LAUNCH_WEBHOOK_SECRET: secret, URL: 'https://waitlist.test' },
  now: () => t,
});
console.error = () => {};
let swept;
try { swept = await (await sweep()).json(); } finally { console.error = originalConsoleError; }
assert.deepEqual(swept, { retried: 1, exhausted: 1 });
assert.deepEqual(sweepCalls, [{ url: 'https://waitlist.test/.netlify/functions/city-launch-worker-background', auth: `Bearer ${secret}` }]);
assert.equal(sweepEvents.get('city:c').exhausted, true);
// Re-sending the launch from Admin after it gave up starts a fresh round.
events.set(`city:${cityId}`, { ...city, status: 'FAILED', attempts: CITY_LAUNCH_MAX_ATTEMPTS, exhausted: true });
assert.equal((await queue(request(city))).status, 202);
assert.equal(events.get(`city:${cityId}`).exhausted, false);
assert.equal(events.get(`city:${cityId}`).attempts, 0);

console.log('City launch emails passed: signed queue, HTTPS worker handoff, city normalization, consent/list suppression, customer and partner copy, idempotency, retry behavior, unsubscribe links, in-progress recipients and the scheduled retry sweep.');
