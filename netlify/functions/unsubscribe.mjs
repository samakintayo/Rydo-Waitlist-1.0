import { getStore } from '@netlify/blobs';
import { validUnsubscribeToken } from './city-launch.mjs';

/**
 * Unsubscribe from RYDO waitlist emails (link in every city-launch email, and its List-Unsubscribe header).
 * - GET shows a confirm button, so link scanners in mail systems can't unsubscribe anyone by opening it.
 * - POST (the button, or a mail app's one-click "List-Unsubscribe=One-Click") unsubscribes:
 *   the waitlist record gets consent "No" (the city-launch worker skips it), and the contact is
 *   removed from the Brevo waitlist list.
 */
const page = (status, title, body, form = '') => new Response(
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · RYDO</title></head>` +
  `<body style="margin:0;background:#f3f4f1;padding:32px 16px;font-family:Arial,sans-serif;color:#0b120d"><main style="max-width:480px;margin:auto;background:#fff;border-radius:24px;padding:32px">` +
  `<p style="font-size:12px;font-weight:700;letter-spacing:1px;color:#52705b">RYDO</p><h1 style="font-size:24px;line-height:1.25">${title}</h1><p style="font-size:16px;line-height:1.6">${body}</p>${form}</main></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } },
);
const escape = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function readEmail(url) {
  try {
    const email = Buffer.from(url.searchParams.get('e') ?? '', 'base64url').toString('utf8').trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
  } catch {
    return null;
  }
}

export function createUnsubscribeHandler({ getStoreImpl = getStore, fetchImpl = fetch, env = process.env, now = () => Date.now() } = {}) {
  return async request => {
    const url = new URL(request.url);
    const email = readEmail(url);
    const token = url.searchParams.get('t');
    if (!email || !validUnsubscribeToken(env, email, token)) {
      return page(400, 'This link isn’t valid', 'The unsubscribe link is incomplete or has been changed. Use the link in your latest RYDO email, or reply to it and we’ll remove you.');
    }
    if (request.method === 'GET') {
      const action = `${url.pathname}?${url.searchParams.toString()}`;
      return page(200, 'Unsubscribe from RYDO emails?', `We’ll stop sending waitlist and launch emails to <strong>${escape(email)}</strong>.`,
        `<form method="post" action="${escape(action)}"><button type="submit" style="margin-top:8px;padding:13px 24px;border:0;border-radius:999px;background:#c1ff2a;color:#00170a;font-weight:700;font-size:16px;cursor:pointer">Unsubscribe</button></form>`);
    }
    if (request.method !== 'POST') return page(405, 'Not available', 'Open the link from your email to unsubscribe.');

    // 1. RYDO's own record: the city-launch worker only emails consent "Yes".
    const submissions = getStoreImpl({ name: 'waitlist-submissions', consistency: 'strong' });
    const entry = await submissions.get(email, { type: 'json' }).catch(() => null);
    if (entry) await submissions.setJSON(email, { ...entry, consent: 'No', unsubscribedAt: new Date(now()).toISOString() });

    // 2. Brevo list (also checked by the worker before every send). "Not in list" counts as done.
    let brevoOk = true;
    if (env.BREVO_API_KEY) {
      const listId = Number(env.BREVO_LIST_ID || 8);
      const response = await fetchImpl(`https://api.brevo.com/v3/contacts/lists/${listId}/contacts/remove`, {
        method: 'POST',
        headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ emails: [email] }),
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null);
      brevoOk = !!response && (response.ok || response.status === 400 || response.status === 404);
    }
    if (!entry && !brevoOk) {
      return page(503, 'Please try again', 'We couldn’t unsubscribe you just now. Try the link again in a few minutes.');
    }
    if (!brevoOk) console.error('Unsubscribe saved, but the Brevo list removal failed; the worker still skips this address.');
    return page(200, 'You’re unsubscribed', 'You won’t get RYDO waitlist or launch emails any more. If you sign up again, we’ll take that as a yes.');
  };
}

export default createUnsubscribeHandler();
