/**
 * pro-claim — Supabase Edge Function (MKT-108 M3, work order 4.6)
 *
 * "I subscribed on Facebook." Called by a SIGNED-IN member from the Account
 * page. The claim uses the email already confirmed on the member's own
 * account: the request carries no email.
 *
 * LAUNCH-1 6c: from the Pro room's claim link the request also carries that
 * link's key and the Facebook name the member typed. A key that is no longer
 * the live one is refused before anything is written; the name goes to the
 * claims queue, where the operator approves. Nothing else is read from it.
 *
 *   - That email is an active row on the Facebook roster → Pro from Facebook,
 *     35 days out.
 *   - It is not → one row in the Admin claims queue.
 *
 * The answer is the SAME either way ({ ok: true }), so the button cannot be
 * used to learn who is a subscriber. The member's Account page then reads
 * their own entitlement rows.
 *
 * Auth: the member's own session token as the bearer. It is checked with the
 * auth server on every call; the public key alone is refused.
 * Writes: one database function, service role only, one transaction.
 * Logs: user id and outcome only. Never an email.
 */
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, payload: unknown) => new Response(JSON.stringify(payload), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) return json(500, { error: 'not configured' });

  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!bearer || bearer === ANON_KEY) return json(401, { error: 'sign in first' });

  // Who is this? Ask the auth server; never trust the token's own text.
  const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: 'Bearer ' + bearer } });
  if (!who.ok) return json(401, { error: 'sign in first' });
  const user = await who.json().catch(() => null) as { id?: string } | null;
  if (!user?.id) return json(401, { error: 'sign in first' });

  const b = await req.json().catch(() => null) as { key?: unknown; name?: unknown } | null;
  const linked = typeof b?.key === 'string';
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${linked ? 'pro_claim_with_name' : 'pro_claim_apply'}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(linked ? { p_user: user.id, p_key: String(b!.key).slice(0, 64), p_name: typeof b!.name === 'string' ? b!.name.slice(0, 200) : '' } : { p_user: user.id }),
  });
  if (!res.ok) {
    console.error(`[pro-claim] user ${user.id}: database refused (${res.status})`);
    return json(500, { error: 'try again' });
  }
  const out = await res.json().catch(() => '') as string;
  console.log(`[pro-claim] user ${user.id}: ${out}`);
  if (out === 'old_link') return json(409, { error: 'old_link' });
  if (out === 'name') return json(422, { error: 'name' });
  return json(200, { ok: true });
});
