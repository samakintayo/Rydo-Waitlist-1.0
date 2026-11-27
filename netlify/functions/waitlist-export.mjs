/**
 * Download every waitlist sign-up (Brevo list BREVO_LIST_ID, default 8) as a CSV file.
 *
 *   https://getrydo.app/.netlify/functions/waitlist-export?token=<WAITLIST_EXPORT_TOKEN>
 *
 * Netlify environment variables: BREVO_API_KEY and WAITLIST_EXPORT_TOKEN (both required; without the
 * token set, the export stays switched off).
 */
import { timingSafeEqual } from 'node:crypto';

const API = 'https://api.brevo.com/v3';
const COLUMNS = [
  ['Joined', c => c.createdAt?.slice(0, 19).replace('T', ' ') ?? ''],
  ['Reference', c => c.attributes?.REFERENCE],
  ['First name', c => c.attributes?.FIRSTNAME],
  ['Last name', c => c.attributes?.LASTNAME],
  ['Email', c => c.email],
  ['Phone', c => c.attributes?.PHONE],
  ['City', c => c.attributes?.CITY],
  ['Waitlist', c => c.attributes?.WAITLIST],
  ['Roles', c => c.attributes?.ROLES],
  ['Sign-up page', c => c.attributes?.SIGNUP_PAGE],
  ['Opted in', c => (c.attributes?.OPT_IN ? 'Yes' : 'No')],
  ['Unsubscribed', c => (c.emailBlacklisted ? 'Yes' : 'No')],
];

const text = (status, body) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

function allowed(given) {
  const expected = process.env.WAITLIST_EXPORT_TOKEN || '';
  if (expected.length < 16 || !given) return false;
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Quotes a CSV cell; a leading = + - @ is prefixed so spreadsheets don't run it as a formula. */
function cell(value) {
  let v = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export default async request => {
  if (request.method !== 'GET') return text(405, 'Use GET.');
  const url = new URL(request.url);
  const token = url.searchParams.get('token') || request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!allowed(token)) return text(401, 'Not allowed.');
  if (!process.env.BREVO_API_KEY) return text(503, 'The waitlist isn’t connected yet.');

  const listId = Number(process.env.BREVO_LIST_ID || 8);
  const contacts = [];
  try {
    for (let offset = 0; ; offset += 500) {
      const response = await fetch(`${API}/contacts/lists/${listId}/contacts?limit=500&offset=${offset}&sort=asc`, {
        headers: { 'api-key': process.env.BREVO_API_KEY, accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error(`Brevo ${response.status}`);
      const page = await response.json();
      contacts.push(...(page.contacts ?? []));
      if (!page.contacts?.length || contacts.length >= (page.count ?? 0)) break;
    }
  } catch (error) {
    console.error('Waitlist export error', error?.message);
    return text(502, 'Couldn’t read the waitlist from Brevo just now. Try again in a minute.');
  }

  const csv = [COLUMNS.map(([name]) => cell(name)).join(','), ...contacts.map(c => COLUMNS.map(([, get]) => cell(get(c))).join(','))].join('\r\n');
  const day = new Date().toISOString().slice(0, 10);
  return new Response(`﻿${csv}\r\n`, {
    status: 200,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="rydo-waitlist-${day}.csv"`,
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex',
    },
  });
};
