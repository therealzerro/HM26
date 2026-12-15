/**
 * console-pro — Supabase Edge Function (OPS-13, operator console, PRO tab). WRITTEN, NOT DEPLOYED.
 *
 * Every call, in this order, and nothing is read from the database before step 3 passes:
 *   1. the caller's own session token is checked with the auth server (the public key alone is refused);
 *   2. the token must carry a fresh second factor: an authenticator-app code at most 12 hours old;
 *   3. the database checks the account is on the operator list (internal_accounts, kind operator) inside the
 *      same function that does the work. A member, a test account and a signed-out caller get the same 403.
 * Every write goes through ONE database function that also writes the operator_log row, in one transaction.
 *
 * Actions: whoami · overview · history { q } · decide { claim, approve, reason } · grant { account, days, reason }
 *          · end { entitlement, reason }
 * Logs: account id and action only. Never an email.
 */
import { readClaims, secondFactorRefusal } from '../_shared/consoleGate.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
/** The console's own address. Empty = no browser origin is allowed (the function then answers no page at all). */
const CONSOLE_ORIGIN = Deno.env.get('CONSOLE_ORIGIN') ?? '';

const cors = (origin: string | null) => ({
  ...(CONSOLE_ORIGIN && origin === CONSOLE_ORIGIN ? { 'Access-Control-Allow-Origin': CONSOLE_ORIGIN, Vary: 'Origin' } : {}),
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
});

const FUNCTIONS: Record<string, (b: Record<string, unknown>) => [string, Record<string, unknown>] | null> = {
  whoami: () => ['console_whoami', {}],
  overview: () => ['console_pro_overview', {}],
  history: b => (typeof b.q === 'string' ? ['console_pro_history', { p_q: b.q }] : null),
  decide: b => (typeof b.claim === 'string' && typeof b.approve === 'boolean' && typeof b.reason === 'string' ? ['console_pro_decide', { p_claim: b.claim, p_approve: b.approve, p_reason: b.reason }] : null),
  grant: b => (typeof b.account === 'string' && typeof b.days === 'number' && typeof b.reason === 'string' ? ['console_pro_grant', { p_account: b.account, p_days: b.days, p_reason: b.reason }] : null),
  end: b => (typeof b.entitlement === 'string' && typeof b.reason === 'string' ? ['console_pro_end', { p_entitlement: b.entitlement, p_reason: b.reason }] : null),
};

Deno.serve(async (req: Request) => {
  const headers = { ...cors(req.headers.get('origin')), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  const json = (status: number, payload: unknown) => new Response(JSON.stringify(payload), { status, headers });
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) return json(500, { error: 'not configured' });

  // 1. Who is this? Ask the auth server; never trust the token's own text for identity.
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!bearer || bearer === ANON_KEY) return json(401, { error: 'sign in first' });
  const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: 'Bearer ' + bearer } });
  if (!who.ok) return json(401, { error: 'sign in first' });
  const user = await who.json().catch(() => null) as { id?: string } | null;
  if (!user?.id) return json(401, { error: 'sign in first' });

  // 2. The second factor, fresh. Read from the token only now that the auth server has accepted it.
  const refusal = secondFactorRefusal(readClaims(bearer), Math.floor(Date.now() / 1000));
  if (refusal) return json(401, { error: refusal });

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const make = body && typeof body.action === 'string' ? FUNCTIONS[body.action] : undefined;
  const call = make ? make(body!) : null;
  if (!call) return json(400, { error: 'bad request' });

  // 3. The database function checks the operator list itself, on every call, before it reads or writes anything.
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${call[0]}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_operator: user.id, ...call[1] }),
  });
  const text = await res.text();
  if (!res.ok) {
    const said = (() => { try { return JSON.parse(text) as { code?: string; message?: string }; } catch { return {}; } })();
    if (said.code === '42501') { console.warn(`[console-pro] ${user.id}: not an operator (${body!.action})`); return json(403, { error: 'closed' }); }
    console.error(`[console-pro] ${user.id}: ${body!.action} refused (${res.status})`);
    // P0001 = a rule the function states in plain words ("A reason is required."): safe to show the operator.
    return json(said.code === 'P0001' ? 422 : 500, { error: said.code === 'P0001' ? said.message : 'try again' });
  }
  console.log(`[console-pro] ${user.id}: ${body!.action}`);
  return new Response(text || 'null', { status: 200, headers });
});
