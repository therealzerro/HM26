// lead-unsubscribe — MKT-110 Part C1 (Ledger 2026-12-15): unsubscribe and delete-my-address for the
// email list (web_leads). DEPLOYED 2026-12-15 (v1) on the operator's yes, with its migration
// (2026_12_15_mkt110_c1_lead_unsubscribe.sql). It refuses every call until the one secret only the
// operator sets (LEAD_LINK_SECRET, 32 characters or more) exists.
//
//   GET  ?t=<token>   shows one small page with two buttons. A GET CHANGES NOTHING: mail scanners and
//                     link previews open links, and must not be able to unsubscribe anyone.
//                     (Since MAIL-2 the one thing a GET may write is the day of a click, on a ?go= link. No GET changes a setting.)
//   POST ?t=<token>   body "List-Unsubscribe=One-Click" (a mail app's own button, RFC 8058) or the
//                     page's first button → unsubscribe. The page's second button → delete the row.
//
// MAIL-2 (Ledger 12/17 9:50 PM ET), same token:
//   GET  ?t=<token>&p=settings        the email-settings page: daily, Sundays only, or stop. A GET changes nothing.
//   POST ?t=<token>&p=settings        setting=daily|weekly|stop. Stop is at once and is kept if the address signs up again.
//   GET  ?t=<token>&go=<door>&m=<id>  notes the day of the click, then sends the reader to that door (a name from a fixed table).
//   ?t=test                           a test email's links: a page that says so. Nothing is read or changed.
//
// The token names a row and is signed (functions/_shared/leadLink.ts); no address is ever in a link,
// in a log line or in an answer. Every answer for a bad token is the same, whatever was wrong with it.
// Without the secret every call is refused (503), as web-lead is without its bot-check secret.

import { goTarget, leadAction, readLeadToken, readRosterToken, readSetting, rosterPage, settingsPage, unsubPage, MIN_SECRET, TEST_TOKEN, type Setting } from '../_shared/leadLink.ts';
// The doors a click may lead to: the same table the emails are built from (bundled from lib/listMail.ts).
import { DOORS } from '../_shared/listMail.gen.js';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const LINK_SECRET = Deno.env.get('LEAD_LINK_SECRET') ?? '';

const page = (status: number, html: string) => new Response(html, {
  status,
  headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  },
});

// ROSTER-MAIL-1: the two addresses the member app is served from. Only its sign-in page asks for the address to fill in.
const APP_ORIGINS = ['https://app.hitmasterzk.com', 'https://hitmasterzk-app.pages.dev'];

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin') ?? '';
  const cors: Record<string, string> = APP_ORIGINS.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : { Vary: 'Origin' };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type' } });
  if (req.method !== 'GET' && req.method !== 'POST') return page(405, unsubPage('bad'));
  if (!SUPABASE_URL || !SERVICE_KEY || LINK_SECRET.length < MIN_SECRET) return page(503, unsubPage('failed'));

  const q = new URL(req.url).searchParams;
  const token = q.get('t'), go = q.get('go'), settings = q.get('p') === 'settings';
  const rpc = (fn: string, args: Record<string, unknown>) => fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  }).catch(() => null);
  if (token === TEST_TOKEN) {
    const to = req.method === 'GET' ? goTarget(DOORS, go, q.get('m')) : null;
    return to ? Response.redirect(to, 302) : page(200, settingsPage('test'));
  }
  if (token?.startsWith('R.')) {
    const sendId = await readRosterToken(token, LINK_SECRET);
    if (q.get('p') === 'address') {
      const said = (status: number, email: string | null) => new Response(JSON.stringify({ email }), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
      if (req.method !== 'POST' || !APP_ORIGINS.includes(origin) || sendId === null) return said(400, null);
      const res = await rpc('press_mail_address', { p_send: sendId });
      const email = res?.ok ? await res.json().catch(() => null) as string | null : null;
      return said(200, typeof email === 'string' ? email : null);   // never logged
    }
    if (sendId === null) return page(400, unsubPage('bad'));
    if (go !== null) {
      const to = req.method === 'GET' && go === 'signIn' ? goTarget(DOORS, go, q.get('m') === 'R2' ? 'R2' : 'R1') : null;
      if (!to) return page(400, unsubPage('bad'));
      return new Response(null, { status: 302, headers: { Location: `${to}&mode=signin#r=${token}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
    }
    if (req.method === 'GET') return page(200, rosterPage('ask', token, q.get('m')));   // a GET changes nothing
    const res = await rpc('press_mail_stop', { p_send: sendId });
    if (!res || !res.ok) { console.error(`[lead-unsubscribe] roster stop: database refused (${res?.status ?? 'no answer'})`); return page(500, unsubPage('failed', token)); }
    console.log('[lead-unsubscribe] roster stop: done');
    return page(200, rosterPage('unsubscribed', token));
  }
  const id = await readLeadToken(token, LINK_SECRET);
  if (id === null) return page(400, unsubPage('bad'));

  if (go !== null) {
    const to = req.method === 'GET' ? goTarget(DOORS, go, q.get('m')) : null;
    if (!to) return page(400, unsubPage('bad'));
    await rpc('web_lead_clicked', { p_id: id });   // the day only; a failure here never stops the reader
    return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  }
  if (settings) {
    if (req.method === 'GET') {
      const now = await rpc('web_lead_setting', { p_id: id });
      const s = now?.ok ? await now.json().catch(() => null) as Setting | null : null;
      return page(200, settingsPage('ask', token ?? '', s));
    }
    const want = readSetting(new URLSearchParams(await req.text().catch(() => '')));
    if (!want) return page(400, settingsPage('ask', token ?? ''));
    const res = await rpc('web_lead_cadence', { p_id: id, p_cadence: want });
    if (!res || !res.ok) { console.error(`[lead-unsubscribe] setting: database refused (${res?.status ?? 'no answer'})`); return page(500, unsubPage('failed', token ?? '')); }
    console.log(`[lead-unsubscribe] setting ${want}: done`);
    return page(200, settingsPage('done', token ?? '', want));
  }

  if (req.method === 'GET') return page(200, unsubPage('ask', token ?? ''));

  const form = new URLSearchParams(await req.text().catch(() => ''));
  const action = leadAction(form);
  const res = await rpc(action === 'delete' ? 'web_lead_delete' : 'web_lead_unsubscribe', { p_id: id });
  if (!res || !res.ok) { console.error(`[lead-unsubscribe] ${action}: database refused (${res?.status ?? 'no answer'})`); return page(500, unsubPage('failed', token ?? '')); }
  console.log(`[lead-unsubscribe] ${action}: done`); // never the row, never the address
  // A row already gone, or already unsubscribed, answers the same as a fresh one: the person's wish is met either way.
  return page(200, unsubPage(action === 'delete' ? 'deleted' : 'unsubscribed', token ?? ''));
});
