// lead-unsubscribe — MKT-110 Part C1 (Ledger 2026-12-15): unsubscribe and delete-my-address for the
// email list (web_leads). DEPLOYED 2026-12-15 (v1) on the operator's yes, with its migration
// (2026_12_15_mkt110_c1_lead_unsubscribe.sql). It refuses every call until the one secret only the
// operator sets (LEAD_LINK_SECRET, 32 characters or more) exists.
//
//   GET  ?t=<token>   shows one small page with two buttons. A GET CHANGES NOTHING: mail scanners and
//                     link previews open links, and must not be able to unsubscribe anyone.
//   POST ?t=<token>   body "List-Unsubscribe=One-Click" (a mail app's own button, RFC 8058) or the
//                     page's first button → unsubscribe. The page's second button → delete the row.
//
// The token names a row and is signed (functions/_shared/leadLink.ts); no address is ever in a link,
// in a log line or in an answer. Every answer for a bad token is the same, whatever was wrong with it.
// Without the secret every call is refused (503), as web-lead is without its bot-check secret.

import { leadAction, readLeadToken, unsubPage, MIN_SECRET } from '../_shared/leadLink.ts';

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

Deno.serve(async (req: Request) => {
  if (req.method !== 'GET' && req.method !== 'POST') return page(405, unsubPage('bad'));
  if (!SUPABASE_URL || !SERVICE_KEY || LINK_SECRET.length < MIN_SECRET) return page(503, unsubPage('failed'));

  const token = new URL(req.url).searchParams.get('t');
  const id = await readLeadToken(token, LINK_SECRET);
  if (id === null) return page(400, unsubPage('bad'));

  if (req.method === 'GET') return page(200, unsubPage('ask', token ?? ''));

  const form = new URLSearchParams(await req.text().catch(() => ''));
  const action = leadAction(form);
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${action === 'delete' ? 'web_lead_delete' : 'web_lead_unsubscribe'}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_id: id }),
  }).catch(() => null);
  if (!res || !res.ok) { console.error(`[lead-unsubscribe] ${action}: database refused (${res?.status ?? 'no answer'})`); return page(500, unsubPage('failed', token ?? '')); }
  console.log(`[lead-unsubscribe] ${action}: done`); // never the row, never the address
  // A row already gone, or already unsubscribed, answers the same as a fresh one: the person's wish is met either way.
  return page(200, unsubPage(action === 'delete' ? 'deleted' : 'unsubscribed', token ?? ''));
});
