/**
 * web-lead — Supabase Edge Function (MKT-109, Ledger order 2026-12-15)
 *
 * The ONE writer of public.web_leads. It takes both forms: the email box on the
 * public site and the join page.
 *
 *   1. origin check (only our own pages may call it from a browser)
 *   2. bot check (Cloudflare Turnstile, verified with Cloudflare from here)
 *   3. email format check; state, page and ?src= cleaned (see _shared/webLead.ts)
 *   4. rate limit per address and per network, and the insert — one database
 *      function, one transaction (public.web_lead_add)
 *
 * An address already on the list gets the SAME answer as a new one ({ ok: true }),
 * so the form cannot be used to learn who is on the list.
 *
 * NO EMAIL IS SENT. Nothing here, and nothing else, sends to this list. Sending
 * waits on SES production access, a postal address for the footer, and the
 * operator's own go; unsubscribe and delete-my-address must exist first.
 *
 * Auth: none (a public form). Deployed with verify_jwt = false.
 * Secrets: TURNSTILE_SECRET_KEY (required — without it every call is refused),
 *          WEB_LEAD_ORIGINS (comma list of allowed origins; a default list below),
 *          WEB_LEAD_PEPPER (optional; salts the rate-limit keys),
 *          WEB_LEAD_PROXY_SECRET (optional; lets the join host's own proxy pass the visitor's network on).
 * Logs: outcome and page only. Never an email, never a network address.
 */
import { checkLead, originAllowed, LOGIN_PAGE } from '../_shared/webLead.ts';
import { mintMemberToken, MIN_MEMBER_SECRET } from '../_shared/memberToken.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const TURNSTILE_SECRET = Deno.env.get('TURNSTILE_SECRET_KEY') ?? '';
const PEPPER = Deno.env.get('WEB_LEAD_PEPPER') ?? SERVICE_KEY.slice(-24);
const PROXY_SECRET = Deno.env.get('WEB_LEAD_PROXY_SECRET') ?? '';
// MKT-111: signs the device token the site's pages keep after a sign-up. Only the operator sets it. Without it the answer carries no token.
const MEMBER_SECRET = Deno.env.get('SITE_MEMBER_TOKEN_SECRET') ?? '';
const ORIGINS = (Deno.env.get('WEB_LEAD_ORIGINS') ?? 'https://hitmasterzk.com,https://www.hitmasterzk.com,https://join.hitmasterzk.com,https://hitmasterzk.pages.dev,https://hitmasterzk-join.pages.dev')
  .split(',').map(s => s.trim()).filter(Boolean);
// The 39 draw pages of the site (site/streams.ts), by page name ("florida", "tri-state"). A value not here is stored as no state.
// __tests__/webLead.test.ts fails if this list and the site's drift apart.
export const LEAD_STREAMS = 'arkansas,arizona,california,colorado,connecticut,district-of-columbia,delaware,florida,georgia,iowa,idaho,illinois,indiana,kansas,kentucky,louisiana,tri-state,michigan,minnesota,missouri,mississippi,north-carolina,nebraska,new-jersey,new-mexico,new-york,ohio,oklahoma,ontario,pennsylvania,quebec,south-carolina,tennessee,texas,virginia,western-canada,washington,wisconsin,west-virginia';
const STREAMS = (Deno.env.get('WEB_LEAD_STREAMS') ?? LEAD_STREAMS).split(',');

const headers = (origin: string | null) => ({
  ...(originAllowed(origin, ORIGINS) ? { 'Access-Control-Allow-Origin': origin as string, Vary: 'Origin' } : {}),
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
});
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))).map(b => b.toString(16).padStart(2, '0')).join('');

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin');
  const viaProxy = !!PROXY_SECRET && req.headers.get('x-lead-proxy') === PROXY_SECRET;
  const json = (status: number, payload: unknown) => new Response(JSON.stringify(payload), { status, headers: headers(origin) });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: headers(origin) });
  if (req.method !== 'POST') return json(405, { error: 'try_again' });
  if (!SUPABASE_URL || !SERVICE_KEY || !TURNSTILE_SECRET) return json(503, { error: 'try_again' });
  if (!viaProxy && !originAllowed(origin, ORIGINS)) return json(403, { error: 'try_again' });

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const checked = checkLead(body, STREAMS);
  if (!checked.ok) return json(400, { error: checked.error === 'email' ? 'email' : 'try_again' });

  const ip = (viaProxy ? req.headers.get('x-lead-ip') : null) ?? req.headers.get('cf-connecting-ip') ?? (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  // The log-in page (Ledger 12:47 PM order, B4). Its bot-check token is spent on the sign-in service, which
  // checks it against the sign-in widget; one token cannot be checked twice. So that page's own server
  // function calls here only AFTER the sign-in service accepted the token, and says so. This path is open
  // to the proxy secret alone: a browser can never claim it. Deployed 2026-12-15 (v5) on the operator's yes.
  const checkedUpstream = viaProxy && checked.lead.source_page === LOGIN_PAGE && req.headers.get('x-lead-checked') === 'login';
  if (checked.lead.source_page === LOGIN_PAGE && !checkedUpstream) return json(403, { error: 'try_again' });
  if (!checkedUpstream) {
    const token = typeof body?.token === 'string' ? body.token : '';
    if (!token || token.length > 4096) return json(400, { error: 'try_again' });
    const form = new URLSearchParams({ secret: TURNSTILE_SECRET, response: token });
    if (ip) form.set('remoteip', ip);
    const seen = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form }).then(r => r.json()).catch(() => null) as { success?: boolean } | null;
    if (!seen?.success) { console.log(`[web-lead] ${checked.lead.source_page}: bot check refused`); return json(400, { error: 'try_again' }); }
  }

  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/web_lead_add`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      p_email: checked.lead.email, p_stream: checked.lead.stream, p_source_page: checked.lead.source_page, p_source_tag: checked.lead.source_tag,
      p_consent: checked.lead.consent_text_version, p_email_key: await sha(`e|${PEPPER}|${checked.lead.email}`), p_net_key: ip ? await sha(`n|${PEPPER}|${ip}`) : null,
    }),
  });
  const outcome = res.ok ? String(await res.json().catch(() => '')) : '';
  if (!res.ok) { console.error(`[web-lead] ${checked.lead.source_page}: database refused (${res.status})`); return json(500, { error: 'try_again' }); }
  console.log(`[web-lead] ${checked.lead.source_page}: ${outcome}`);
  if (outcome === 'limited') return json(429, { error: 'try_again' });
  // 'added' and 'already' answer alike, token included (MKT-111): the token holds nothing personal and
  // opens only today's free board, so a repeat address is not told apart from a new one.
  // Deployed 2026-12-15 on the operator's yes.
  return json(200, { ok: true, ...(MEMBER_SECRET.length >= MIN_MEMBER_SECRET ? { token: await mintMemberToken(MEMBER_SECRET, Date.now()) } : {}) });
});
