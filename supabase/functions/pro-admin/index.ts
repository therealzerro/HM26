/**
 * pro-admin — Supabase Edge Function (MKT-108 M3, work order 4.8)
 *
 * The Admin app's Pro desk: the claims queue, who is Pro now, grant or revoke
 * by hand (a reason is required), and applying a roster import to site members. OPERATOR-TRIGGERED ONLY (OPS-01): no cron, webhook or scheduler.
 *
 * Auth: X-Admin-Key (Admin app) or the service key as the bearer (repo scripts),
 *       the same gate site-publish and reel-run use.
 * Writes: database functions only, each one transaction.
 * Logs: action and ids. Never an email.
 *
 * POST body: { action, ... }
 *   overview                                  → { claims: [...], active: [...] }
 *   decide   { claim_id, approve, roster_email?, note? } → { result: 'granted' | 'declined' }
 *   grant    { email, days, reason }          → { expires_at }
 *   revoke   { entitlement_id, reason }       → { ok: true }
 *   roster_sync { emails?, end_missing? }     → { confirmed, churned, missing, ended_missing, granted_from_queue }
 *     emails = what a roster import listed (omit when there was no import);
 *     end_missing true = members the import does not list end in 7 days.
 */

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ADMIN_OPS_KEY = Deno.env.get('ADMIN_OPS_KEY') ?? '';
const BY = 'admin app';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-admin-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, payload: unknown) => new Response(JSON.stringify(payload), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Length-independent, constant-time string comparison. */
function same(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
function callerAllowed(req: Request): boolean {
  const given = req.headers.get('x-admin-key') ?? '';
  if (ADMIN_OPS_KEY && given && same(given, ADMIN_OPS_KEY)) return true;
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  return !!SERVICE_KEY && !!bearer && same(bearer, SERVICE_KEY);
}

async function rpc(fn: string, args: Record<string, unknown>): Promise<{ ok: boolean; data: any }> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, data };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!callerAllowed(req)) return json(401, { error: 'unauthorized' });
  if (!SUPABASE_URL || !SERVICE_KEY) return json(500, { error: 'not configured' });

  let p: Record<string, any>;
  try { p = await req.json(); } catch { return json(400, { error: 'bad JSON' }); }

  let out: { ok: boolean; data: any };
  switch (p.action) {
    case 'overview': out = await rpc('pro_admin_overview', {}); break;
    case 'decide': out = await rpc('pro_claim_decide', { p_claim: p.claim_id, p_approve: p.approve === true, p_roster_email: p.roster_email ?? null, p_note: p.note ?? null, p_by: BY }); break;
    case 'grant': out = await rpc('pro_admin_grant', { p_email: String(p.email ?? ''), p_days: Number(p.days), p_reason: String(p.reason ?? ''), p_by: BY }); break;
    case 'revoke': out = await rpc('pro_admin_revoke', { p_entitlement: p.entitlement_id, p_reason: String(p.reason ?? ''), p_by: BY }); break;
    case 'roster_sync': out = await rpc('pro_roster_sync', { p_emails: Array.isArray(p.emails) ? p.emails.map(String) : null, p_end_missing: p.end_missing === true, p_by: BY }); break;
    default: return json(400, { error: 'unknown action' });
  }
  // The database's own refusals ("A reason is required.") are written for the operator; pass them on.
  if (!out.ok) return json(400, { error: String(out.data?.message ?? 'refused') });
  console.log(`[pro-admin] ${p.action} ok`);
  switch (p.action) {
    case 'overview': return json(200, out.data);
    case 'decide': return json(200, { result: out.data });
    case 'grant': return json(200, { expires_at: out.data });
    case 'roster_sync': return json(200, out.data);
    default: return json(200, { ok: true });
  }
});
