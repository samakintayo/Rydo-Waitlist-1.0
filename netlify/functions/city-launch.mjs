import { createHmac, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

function cityLaunchInput(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { eventId, cityId, cityCode, cityName } = value;
  if (!UUID.test(eventId) || !UUID.test(cityId)) return null;
  if (typeof cityCode !== 'string' || !/^[A-Z0-9_-]{2,40}$/.test(cityCode)) return null;
  if (typeof cityName !== 'string' || cityName.trim().length < 2 || cityName.trim().length > 80) return null;
  return { eventId, cityId, cityCode, cityName: cityName.trim() };
}

/**
 * Unsubscribe links carry the email and an HMAC of it, so nobody can unsubscribe someone else.
 * Uses UNSUBSCRIBE_SECRET, or the webhook secret with a separate label so the two never collide.
 */
function unsubscribeKey(env) {
  return env.UNSUBSCRIBE_SECRET || `unsubscribe:${env.CITY_LAUNCH_WEBHOOK_SECRET ?? ''}`;
}
export function unsubscribeToken(env, email) {
  return createHmac('sha256', unsubscribeKey(env)).update(String(email).trim().toLowerCase()).digest('base64url');
}
export function validUnsubscribeToken(env, email, token) {
  if (typeof token !== 'string' || !email) return false;
  const expected = Buffer.from(unsubscribeToken(env, email));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
export function unsubscribeUrl(env, email) {
  const url = new URL('/.netlify/functions/unsubscribe', env.URL);
  url.searchParams.set('e', Buffer.from(String(email).trim().toLowerCase()).toString('base64url'));
  url.searchParams.set('t', unsubscribeToken(env, email));
  return url.toString();
}

function authorized(request, secret) {
  return typeof secret === 'string' && secret.length >= 32 && request.headers.get('authorization') === `Bearer ${secret}`;
}

export function createCityLaunchHandler({ getStoreImpl = getStore, fetchImpl = fetch, env = process.env } = {}) {
  return async request => {
    if (request.method !== 'POST') return json(405, { error: 'Use POST.' });
    if (!env.CITY_LAUNCH_WEBHOOK_SECRET || env.CITY_LAUNCH_WEBHOOK_SECRET.length < 32) {
      return json(503, { error: 'City launch notifications are not configured.' });
    }
    if (!authorized(request, env.CITY_LAUNCH_WEBHOOK_SECRET)) return json(401, { error: 'Unauthorized.' });

    let input;
    try {
      input = cityLaunchInput(await request.json());
    } catch {
      return json(400, { error: 'Invalid city launch event.' });
    }
    if (!input) return json(400, { error: 'Invalid city launch event.' });
    if (!env.URL) return json(503, { error: 'City launch worker URL is not configured.' });

    const origin = new URL(env.URL);
    if (origin.protocol !== 'https:') return json(503, { error: 'City launch worker URL must use HTTPS.' });
    const events = getStoreImpl({ name: 'city-launch-events', consistency: 'strong' });
    const key = `city:${input.cityId}`;
    const current = await events.get(key, { type: 'json' });
    if (current?.status === 'DONE') return json(202, { accepted: true, alreadyProcessed: true });
    if (!current) {
      await events.setJSON(key, { ...input, status: 'PENDING', attempts: 0, createdAt: new Date().toISOString() });
    } else if (current.exhausted) {
      // A launch event re-sent after the automatic retries gave up starts a fresh round of retries.
      await events.setJSON(key, { ...current, attempts: 0, exhausted: false });
    }

    const worker = await fetchImpl(new URL('/.netlify/functions/city-launch-worker-background', origin), {
      method: 'POST',
      headers: { authorization: `Bearer ${env.CITY_LAUNCH_WEBHOOK_SECRET}`, 'content-type': 'application/json' },
      body: JSON.stringify({ cityId: input.cityId }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!worker.ok) return json(503, { error: 'City launch email worker could not be started.' });
    return json(202, { accepted: true });
  };
}

export function normalizeCityName(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\b(city|state|fct|nigeria)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function launchEmail(entry, cityName, unsubscribe) {
  const firstName = String(entry.name ?? '').trim().split(/\s+/)[0] || 'there';
  const partner = entry.waitlist === 'Partner';
  const subject = `RYDO is now live in ${cityName}`;
  const message = partner
    ? `RYDO has launched in ${cityName}. Open the RYDO app to apply or sign in and start earning in your city.`
    : `RYDO is now available in ${cityName}. Open the RYDO app to book rides and deliveries in your city.`;
  const escape = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return {
    subject,
    text: `Hi ${firstName},\n\n${message}\n\nMove on your terms.\nhttps://getrydo.app\n\nYou're getting this because you joined the RYDO waitlist. Unsubscribe: ${unsubscribe}`,
    html: `<!doctype html><html lang="en"><body style="margin:0;background:#f3f4f1;padding:32px 16px;font-family:Arial,sans-serif;color:#0b120d"><main style="max-width:520px;margin:auto;background:#fff;border-radius:24px;padding:32px"><p style="font-size:12px;font-weight:700;letter-spacing:1px;color:#52705b">RYDO CITY LAUNCH</p><h1 style="font-size:26px;line-height:1.2">${escape(subject)}</h1><p style="font-size:16px;line-height:1.6">Hi ${escape(firstName)},</p><p style="font-size:16px;line-height:1.6">${escape(message)}</p><a href="https://getrydo.app" style="display:inline-block;margin-top:12px;padding:13px 24px;border-radius:999px;background:#c1ff2a;color:#00170a;text-decoration:none;font-weight:700">Open RYDO</a><p style="margin-top:28px;color:#68736b;font-size:12px">RYDO · Move on your terms · <a href="https://getrydo.app" style="color:#68736b">getrydo.app</a></p><p style="color:#68736b;font-size:12px">You're getting this because you joined the RYDO waitlist. <a href="${escape(unsubscribe)}" style="color:#68736b">Unsubscribe</a></p></main></body></html>`,
  };
}

async function brevo(fetchImpl, apiKey, path, body) {
  const response = await fetchImpl(`https://api.brevo.com/v3${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(10_000),
  });
  let data = {};
  try { data = await response.json(); } catch {}
  return { ok: response.ok, status: response.status, data };
}

export function createCityLaunchWorker({ getStoreImpl = getStore, fetchImpl = fetch, env = process.env, now = () => Date.now(), sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  return async request => {
    if (request.method !== 'POST' || !authorized(request, env.CITY_LAUNCH_WEBHOOK_SECRET)) return json(401, { error: 'Unauthorized.' });
    let input;
    try { input = await request.json(); } catch { return json(400, { error: 'Invalid city launch event.' }); }
    if (!input || !UUID.test(input.cityId)) return json(400, { error: 'Invalid city launch event.' });
    if (!env.BREVO_API_KEY) throw new Error('Brevo is not configured for city launch emails.');
    // Every email carries a working unsubscribe link, so the site address must be known before sending.
    if (!env.URL || new URL(env.URL).protocol !== 'https:') throw new Error('URL must be the site HTTPS address for unsubscribe links.');

    const events = getStoreImpl({ name: 'city-launch-events', consistency: 'strong' });
    const submissions = getStoreImpl({ name: 'waitlist-submissions', consistency: 'strong' });
    const key = `city:${input.cityId}`;
    const event = await events.get(key, { type: 'json' });
    if (!event) return json(404, { error: 'City launch event not found.' });
    if (event.status === 'DONE') return json(200, { sent: 0, skipped: 0 });
    if (event.status === 'PROCESSING' && Date.parse(event.leaseUntil ?? '') > now()) return json(202, { accepted: true });

    const listId = Number(env.BREVO_LIST_ID || 8);
    if (!Number.isInteger(listId) || listId < 1) throw new Error('BREVO_LIST_ID must be a positive integer.');
    const leaseUntil = new Date(now() + 20 * 60_000).toISOString();
    const attempts = (event.attempts ?? 0) + 1;
    const lastAttemptAt = new Date(now()).toISOString();
    await events.setJSON(key, { ...event, status: 'PROCESSING', attempts, leaseUntil, lastAttemptAt });

    let sent = 0;
    let skipped = 0;
    let failed = 0;
    const deliver = async blob => {
      const entry = await submissions.get(blob.key, { type: 'json' });
      if (!entry || entry.consent !== 'Yes' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry.email ?? '') || normalizeCityName(entry.city) !== normalizeCityName(event.cityName)) {
        return 'skipped';
      }

      const record = entry.cityLaunchEmails ?? {};
      const previous = record[event.cityId];
      if (previous?.status === 'SENT' || previous?.status === 'SKIPPED') return 'skipped';
      // Another run may still be sending this one. It is not done, so this run must not finish the
      // launch as DONE; failing it here leaves the event FAILED, and the scheduled retry comes back.
      if (previous?.status === 'SENDING' && now() - Date.parse(previous.startedAt ?? '') < 20 * 60_000) throw new Error('Recipient is still being sent by another run.');
      const setMarker = async status => {
        await submissions.setJSON(blob.key, {
          ...entry,
          cityLaunchEmails: { ...record, [event.cityId]: { status, startedAt: new Date(now()).toISOString() } },
        });
      };

      let lastError;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await setMarker('SENDING');
          const contact = await brevo(fetchImpl, env.BREVO_API_KEY, `/contacts/${encodeURIComponent(entry.email)}`);
          if (contact.status === 404) {
            await setMarker('SKIPPED');
            return 'skipped';
          }
          if (!contact.ok) throw new Error(`Brevo contact lookup returned HTTP ${contact.status}`);
          if (contact.data.emailBlacklisted || !contact.data.listIds?.includes(listId)) {
            await setMarker('SKIPPED');
            return 'skipped';
          }
          const unsubscribe = unsubscribeUrl(env, entry.email);
          const email = launchEmail(entry, event.cityName, unsubscribe);
          const response = await brevo(fetchImpl, env.BREVO_API_KEY, '/smtp/email', {
            sender: { name: 'RYDO', email: env.EMAIL_FROM || 'noreply@getrydo.app' },
            to: [{ email: entry.email, name: entry.name }],
            subject: email.subject,
            htmlContent: email.html,
            textContent: email.text,
            tags: ['city-launch', `city-${event.cityCode.toLowerCase()}`],
            headers: { 'List-Unsubscribe': `<${unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
          });
          if (!response.ok) throw new Error(`Brevo city launch email returned HTTP ${response.status}`);
          await setMarker('SENT');
          return 'sent';
        } catch (error) {
          lastError = error;
          await setMarker('FAILED');
          if (attempt < 2) await sleep(250 * (attempt + 1));
        }
      }
      throw lastError;
    };

    try {
      for await (const page of submissions.list({ paginate: true })) {
        const blobs = page.blobs ?? [];
        for (let i = 0; i < blobs.length; i += 4) {
          const results = await Promise.allSettled(blobs.slice(i, i + 4).map(deliver));
          for (const result of results) {
            if (result.status === 'rejected') failed++;
            else if (result.value === 'sent') sent++;
            else skipped++;
          }
        }
      }
      if (failed) throw new Error(`City launch email delivery failed for ${failed} waitlist recipient(s).`);
      await events.setJSON(key, { ...event, status: 'DONE', attempts, lastAttemptAt, sent, skipped, completedAt: new Date(now()).toISOString(), leaseUntil: null });
      return json(200, { sent, skipped });
    } catch (error) {
      await events.setJSON(key, { ...event, status: 'FAILED', attempts, lastAttemptAt, sent, skipped, failed, leaseUntil: null, lastError: 'City launch emails could not all be delivered.' });
      console.error(`City launch emails for ${event.cityCode} failed for ${failed} waitlist recipient(s).`);
      throw error;
    }
  };
}

/** After this many worker runs a launch stops retrying and is logged for a person to look at. */
export const CITY_LAUNCH_MAX_ATTEMPTS = 6;
const RETRY_BASE_MS = 15 * 60_000;
const RETRY_MAX_MS = 6 * 60 * 60_000;

/** Is this launch event due another worker run? Exported for the check script. */
export function cityLaunchRetryDue(event, at) {
  if (!event || event.status === 'DONE' || event.exhausted) return false;
  if ((event.attempts ?? 0) >= CITY_LAUNCH_MAX_ATTEMPTS) return false;
  if (event.status === 'PENDING') return at - Date.parse(event.createdAt ?? '') > 10 * 60_000; // worker never started
  if (event.status === 'PROCESSING') return Date.parse(event.leaseUntil ?? '') < at; // worker died (e.g. 15-minute limit)
  if (event.status === 'FAILED') {
    const wait = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** Math.max(0, (event.attempts ?? 1) - 1));
    return at - Date.parse(event.lastAttemptAt ?? event.createdAt ?? '') >= wait;
  }
  return false;
}

/**
 * Scheduled sweep: restarts the worker for launches that failed, stalled or never started, with
 * backoff (15 min, 30 min, 1 h … up to 6 h). Gives up after CITY_LAUNCH_MAX_ATTEMPTS runs and logs it.
 */
export function createCityLaunchRetry({ getStoreImpl = getStore, fetchImpl = fetch, env = process.env, now = () => Date.now() } = {}) {
  return async () => {
    if (!env.CITY_LAUNCH_WEBHOOK_SECRET || !env.URL) return json(503, { error: 'City launch retries are not configured.' });
    const events = getStoreImpl({ name: 'city-launch-events', consistency: 'strong' });
    const at = now();
    let retried = 0;
    let exhausted = 0;
    for await (const page of events.list({ paginate: true })) {
      for (const { key } of page.blobs ?? []) {
        const event = await events.get(key, { type: 'json' });
        if (!event || event.status === 'DONE' || event.exhausted) continue;
        if ((event.attempts ?? 0) >= CITY_LAUNCH_MAX_ATTEMPTS && event.status !== 'PROCESSING') {
          await events.setJSON(key, { ...event, exhausted: true });
          console.error(`City launch emails for ${event.cityCode} gave up after ${event.attempts} attempts; resend the launch event after fixing the cause.`);
          exhausted++;
          continue;
        }
        if (!cityLaunchRetryDue(event, at)) continue;
        const response = await fetchImpl(new URL('/.netlify/functions/city-launch-worker-background', env.URL), {
          method: 'POST',
          headers: { authorization: `Bearer ${env.CITY_LAUNCH_WEBHOOK_SECRET}`, 'content-type': 'application/json' },
          body: JSON.stringify({ cityId: event.cityId }),
          signal: AbortSignal.timeout(10_000),
        }).catch(() => null);
        if (response?.ok) retried++;
        else console.error(`City launch retry for ${event.cityCode} could not start the worker.`);
      }
    }
    return json(200, { retried, exhausted });
  };
}

export default createCityLaunchHandler();
