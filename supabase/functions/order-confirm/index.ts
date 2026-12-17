/**
 * order-confirm — Supabase Edge Function (OPS-13, payments). WRITTEN, NOT DEPLOYED, and OFF: while PAYMENTS_LIVE is
 * false, or the console's `payments` switch is off (OPS-15 C), it answers every caller 404 before reading the body. There is no real provider behind it.
 *
 * When on: the provider's signature is checked over the exact bytes received; a bad one is refused and nothing is
 * stored (so a stranger cannot fill the table). A good one goes to ONE database function, which locks the order, compares
 * the amount and currency with the order's own, writes the event, and grants Pro in the same transaction. A repeat of
 * the same delivery is answered 200 and changes nothing. Logs: delivery outcome only, never a body.
 */
import { PAYMENTS_LIVE, testProvider } from '../_shared/payments.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const MAX_BYTES = 20_000;

/** The `payments` row of operator_switches (OPS-15 C). Both it and PAYMENTS_LIVE must be on. */
async function paymentsSwitchOn(): Promise<boolean> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/switch_on`, {
      method: 'POST', headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_key: 'payments' }),
    });
    return res.ok && (await res.json()) === true;
  } catch { return false; }
}

Deno.serve(async (req: Request) => {
  const answer = (status: number, word: string) => new Response(word, { status, headers: { 'Cache-Control': 'no-store' } });
  if (!PAYMENTS_LIVE) return answer(404, 'not found');
  // OPS-15 C: the console switch too, read on every call before anything else; any failure to read it = off.
  if (!(await paymentsSwitchOn())) return answer(404, 'not found');
  if (req.method !== 'POST') return answer(405, 'POST only');
  const provider = testProvider(Deno.env.get('ORDER_TEST_SECRET') ?? '');
  const raw = new Uint8Array(await req.arrayBuffer());
  if (raw.length > MAX_BYTES) return answer(413, 'too large');
  if (!(await provider.verifyConfirmation(raw, req.headers.get('x-order-signature')))) { console.warn('[order-confirm] signature refused'); return answer(401, 'refused'); }
  const c = provider.parseConfirmation(raw);
  if (!c) return answer(400, 'bad request');
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', raw)), b => b.toString(16).padStart(2, '0')).join('');
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/order_confirm`, {
    method: 'POST', headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_provider: provider.name, p_delivery: c.delivery, p_ref: c.ref, p_kind: c.kind, p_cents: c.cents, p_currency: c.currency, p_hash: hash }),
  });
  if (!res.ok) { console.error(`[order-confirm] database refused (${res.status})`); return answer(500, 'try again'); }  // the provider sends it again
  console.log('[order-confirm] ' + String(await res.json()));
  return answer(200, 'ok');
});
