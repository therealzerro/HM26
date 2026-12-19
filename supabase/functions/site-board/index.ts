// site-board — MKT-111 (Ledger 2026-12-15): today's All-Day board for the public site, read-only.
// DEPLOYED v1 2026-12-15 on the operator's yes. Needs its migration (2026_12_15_mkt111_site_board.sql, applied) and
// one secret only the operator sets (SITE_MEMBER_TOKEN_SECRET, set by him).
//
// THE HARD GATE. Today's numbers 2 to 6 are in no page, no script and no other public answer until
// the day is fully graded. This function is the only door to them, and it opens only when ALL hold:
//   - the caller sends a device token this server signed (functions/_shared/memberToken.ts), not run out;
//   - today's All-Day board has passed its public release (the one clock: public.board_opens_at, the same table as _shared/openTimes.ts) and is a whole, posted board
//     (the same view the site is built from decides that: public.site_public_boards);
//   - the caller's network is under the hourly limit.
// With NO token it answers with the number posted 1st only, after the same release. That number is
// public on the page already; this lets a page that was built before that show it without a new
// publish (Ledger Q7: no timer; the visitor's own page load is the event).
//
//   GET, header "Authorization: Bearer <token>" (optional)
//   200 { date, set_at, before, member, rows: [{ rank, n, e }] }     rows: 1 without a token, 6 with one
//   401 { error: 'token' }      a token was sent and is forged or run out (the page forgets it)
//   403 { error: 'origin' }     only when WEB_LEAD_ORIGINS is set and the page is not on that list
//
//   GET ?mark=1, header "Authorization: Bearer <the member's own sign-in>"        (queue item 8d, the web app only)
//   200 { mark, days }          a fresh 30-day marker (memberToken.ts: an end date and a signature, nothing else)
//   401 { error: 'signin' }     no sign-in, or one the auth server refuses (signed out, ended or blocked)
//   503 { error: 'try_again' }
//   It reads no board, writes no row, and the sign-in is never logged. It does not look at the page list above: the sign-in is the gate.
//
//   GET ?offer=pro7&src=ig     (PRO7-1: the offer page) 200 { on }   public; counts one visit by link, nothing about the person
//
//   GET ?best=midday|evening    (OPEN-TIMES-1: the home card and the join card, once yesterday's Pro board has opened to Free)
//   200 { date, scope, rows: 6 of { rank, n, e }, finds: [[rank, stream, part, type]] }
//   404 { error: 'none' }       before it opens to Free, or its draws are not graded, or it was not posted (one answer for all)
//   Public by then, so it needs no token; the answer is the same for everyone and kept 5 minutes.
//   404 { error: 'none' }       before release, or no board posted today (one answer for both)
//   429 { error: 'limited' }
// It writes one rate-limit row (a one-way hash of the network address) and nothing else.
// It logs counts and states only: never a number, a token or a network address.

import { originAllowed } from '../_shared/webLead.ts';
import { afterAnswer, wakeAlerts, wakeMail } from '../_shared/mailWake.ts';
import { bearer, MARKER_DAYS, memberTokenValid, mintMarker, MIN_MEMBER_SECRET } from '../_shared/memberToken.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const MEMBER_SECRET = Deno.env.get('SITE_MEMBER_TOKEN_SECRET') ?? '';
const PEPPER = Deno.env.get('WEB_LEAD_PEPPER') ?? SERVICE_KEY.slice(-24);
// Which pages may ask. This file names no address of ours (the link check, MKT-107-R1, stays as it is): when the
// operator has set WEB_LEAD_ORIGINS, only those pages may ask; when it is not set, any page may. That is safe because
// the origin was never the gate: the token is. A page elsewhere has no token of ours (a browser keeps it for our pages
// only), so the most it can read is the number posted 1st, which is public, and the hourly limit still counts it.
const ORIGINS = (Deno.env.get('WEB_LEAD_ORIGINS') ?? '').split(',').map(s => s.trim()).filter(Boolean);

const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))).map(b => b.toString(16).padStart(2, '0')).join('');

interface Answer { state?: string; date?: string; scope?: string; set_at?: string; before?: boolean; rows?: unknown[]; finds?: unknown[] }
async function ask(fn: string, args: Record<string, unknown>): Promise<Answer | null> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  }).catch(() => null);
  if (!res || !res.ok) { console.error(`[site-board] database refused (${res?.status ?? 'no answer'})`); return null; }
  return await res.json().catch(() => ({})) as Answer;
}
async function netKey(req: Request): Promise<string | null> {
  const ip = req.headers.get('cf-connecting-ip') ?? (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  return ip ? await sha(`b|${PEPPER}|${ip}`) : null;
}
const etDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
/** An opened board, the same for everyone. A new day empties it: "yesterday" is then another board. */
const kept = new Map<string, { at: number; day: string; body: unknown }>();

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin');
  const ok = ORIGINS.length === 0 || originAllowed(origin, ORIGINS);
  const headers: Record<string, string> = {
    ...(ORIGINS.length === 0 ? { 'Access-Control-Allow-Origin': '*' } : ok ? { 'Access-Control-Allow-Origin': origin as string, Vary: 'Origin' } : {}),
    'Access-Control-Allow-Headers': 'authorization', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Max-Age': '86400',
    'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex',
  };
  const json = (status: number, payload: unknown) => new Response(JSON.stringify(payload), { status, headers });
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'GET') return json(405, { error: 'method' });
  if (!SUPABASE_URL || !SERVICE_KEY) return json(503, { error: 'try_again' });
  if (new URL(req.url).searchParams.get('mark') === '1') {
    headers['Access-Control-Allow-Origin'] = '*';   // no cookie is used or set here; the caller must hold a member's sign-in
    const signIn = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(req.headers.get('authorization') ?? '')?.[1];
    if (!signIn) return json(401, { error: 'signin' });
    if (MEMBER_SECRET.length < MIN_MEMBER_SECRET) return json(503, { error: 'try_again' });
    const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + signIn } }).catch(() => null);
    if (!who || who.status >= 500) return json(503, { error: 'try_again' });
    const user = who.ok ? await who.json().catch(() => null) as { id?: string } | null : null;
    if (!user?.id) return json(401, { error: 'signin' });
    console.log('[site-board] marker: 1');
    afterAnswer(wakeAlerts(SUPABASE_URL, SERVICE_KEY));   // OPS-ALERTS-1: a member has just signed in
    return json(200, { mark: await mintMarker(MEMBER_SECRET, Date.now()), days: MARKER_DAYS });
  }
  if (new URL(req.url).searchParams.get('wake') === '1') {   // OPS-ALERTS-1: the scheduled check knocks here. It opens nothing and says nothing: the database decides whether an alert waits, one sender at a time
    afterAnswer(wakeAlerts(SUPABASE_URL, SERVICE_KEY)); return new Response(null, { status: 204, headers });
  }
  const offer = new URL(req.url).searchParams.get('offer');
  if (offer !== null) {   // PRO7-1: the offer page asks whether the offer is on; the same question counts the visit, with no person in it
    headers['Access-Control-Allow-Origin'] = '*';
    if (offer !== 'pro7') return json(404, { error: 'none' });
    const said = await ask('pro7_visit', { p_src: (new URL(req.url).searchParams.get('src') ?? '').slice(0, 24) }) as { on?: boolean } | null;
    return said ? json(200, { on: said.on === true }) : json(500, { error: 'try_again' });
  }
  const best = new URL(req.url).searchParams.get('best');
  if (best !== null) {
    headers['Access-Control-Allow-Origin'] = '*';
    if (best !== 'midday' && best !== 'evening') return json(404, { error: 'none' });
    const hit = kept.get(best);
    if (!hit || Date.now() - hit.at > 5 * 60_000 || hit.day !== etDay()) {
      const out = await ask('site_board_best', { p_net_key: await netKey(req), p_scope: best });
      if (!out) return json(500, { error: 'try_again' });
      if (out.state === 'limited') return json(429, { error: 'limited' });
      if (out.state !== 'ok' || !Array.isArray(out.rows) || out.rows.length !== 6) return json(404, { error: 'none' });
      kept.set(best, { at: Date.now(), day: etDay(), body: { date: out.date, scope: out.scope, rows: out.rows, finds: out.finds ?? [] } });
      console.log(`[site-board] best: ${out.rows.length}`);
    }
    headers['Cache-Control'] = 'public, max-age=300';
    return json(200, kept.get(best)!.body);
  }
  if (!ok) return json(403, { error: 'origin' });

  const token = bearer(req.headers.get('authorization'));
  const sentSomething = !!req.headers.get('authorization');
  const member = token ? await memberTokenValid(token, MEMBER_SECRET, Date.now()) : false;
  // A header that is not a good token is refused outright: it never falls back to the open answer by accident.
  if (sentSomething && !member) return json(401, { error: 'token' });

  const out = await ask('site_board_today', { p_net_key: await netKey(req), p_member: member });
  if (!out) return json(500, { error: 'try_again' });
  if (out?.state === 'limited') return json(429, { error: 'limited' });
  afterAnswer(wakeAlerts(SUPABASE_URL, SERVICE_KEY));   // OPS-ALERTS-1
  afterAnswer(wakeMail(SUPABASE_URL, SERVICE_KEY));   // OPEN-TIMES-1: a list email's wait that broke off is taken up again
  if (out?.state !== 'ok' || !Array.isArray(out.rows)) return json(404, { error: 'none' });
  // Belt and braces: whatever the database sent, a caller without a token never gets more than the first.
  const rows = member ? out.rows.slice(0, 6) : out.rows.slice(0, 1);
  console.log(`[site-board] ${member ? 'member' : 'open'}: ${rows.length}`);
  return json(200, { date: out.date, set_at: out.set_at, before: out.before === true, member, rows });
});
