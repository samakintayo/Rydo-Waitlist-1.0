/**
 * Every waitlist submission, from RYDO's own store (Netlify Blobs "waitlist-submissions"):
 *
 *   https://getrydo.app/.netlify/functions/waitlist-export?token=<WAITLIST_EXPORT_TOKEN>                CSV download
 *   …&format=html   a table to read in the browser (with a Download CSV link)
 *   …&format=json   raw records
 *   …&source=brevo  the Brevo list instead (BREVO_LIST_ID, default 8), as CSV
 *
 * Netlify environment variable WAITLIST_EXPORT_TOKEN is required (without it the export stays off).
 */
import { timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';

const STORE_COLUMNS = [
  ['Joined', r => r.createdAt?.slice(0, 19).replace('T', ' ') ?? ''],
  ['Last updated', r => r.updatedAt?.slice(0, 19).replace('T', ' ') ?? ''],
  ['Reference', r => r.reference],
  ['Name', r => r.name],
  ['Email', r => r.email],
  ['Phone', r => r.phone],
  ['City', r => r.city],
  ['Waitlist', r => r.waitlist],
  ['Roles', r => r.roles],
  ['Sign-up page', r => r.page],
  ['Consent', r => r.consent ?? 'Yes'],
  ['Times submitted', r => r.submissions ?? 1],
];

async function storedSubmissions() {
  const store = getStore({ name: 'waitlist-submissions', consistency: 'strong' });
  const { blobs } = await store.list();
  const records = await Promise.all(blobs.map(blob => store.get(blob.key, { type: 'json' }).catch(() => null)));
  return records.filter(Boolean).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

const esc = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function htmlTable(records, token) {
  const head = STORE_COLUMNS.map(([name]) => `<th>${esc(name)}</th>`).join('');
  const rows = records.map(r => `<tr>${STORE_COLUMNS.map(([, get]) => `<td>${esc(get(r))}</td>`).join('')}</tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>RYDO waitlist</title>
<style>body{margin:0;padding:24px 16px;font:14px/1.5 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;background:#F6F8F0;color:#00170A}h1{font-size:22px;margin:0 0 4px}p{margin:0 0 16px;color:#4D5C52}a.btn{display:inline-block;background:#00170A;color:#C1FF2A;padding:10px 18px;border-radius:99px;text-decoration:none;font-weight:700;margin-bottom:16px}.wrap{overflow:auto;background:#fff;border:1px solid #DDE4D3;border-radius:14px}table{border-collapse:collapse;min-width:900px;width:100%}th,td{padding:9px 12px;border-bottom:1px solid #EEF1E8;text-align:left;white-space:nowrap}th{position:sticky;top:0;background:#12301F;color:#fff;font-weight:700}</style></head>
<body><h1>RYDO waitlist</h1><p>${records.length} submission${records.length === 1 ? '' : 's'} · newest last</p><a class="btn" href="?token=${encodeURIComponent(token)}">Download CSV</a><div class="wrap"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div></body></html>`;
}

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
  const format = url.searchParams.get('format');
  const day = new Date().toISOString().slice(0, 10);
  if (url.searchParams.get('source') !== 'brevo') {
    let records;
    try { records = await storedSubmissions(); } catch (error) { console.error('Waitlist store read failed', error?.message); return text(502, 'Couldn’t read the waitlist just now. Try again in a minute.'); }
    if (format === 'json') return new Response(JSON.stringify(records, null, 2), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
    if (format === 'html') return new Response(htmlTable(records, token), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' } });
    const csv = [STORE_COLUMNS.map(([name]) => cell(name)).join(','), ...records.map(r => STORE_COLUMNS.map(([, get]) => cell(get(r))).join(','))].join('\r\n');
    return new Response(`\uFEFF${csv}\r\n`, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="rydo-waitlist-${day}.csv"`, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  }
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
