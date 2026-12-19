/**
 * reel-gate — Supabase Edge Function (CONSOLE-REELS-1 part B, Ledger 2026-12-18 11:12 AM ET).
 * The only door the reel run on GitHub has. Allowed requests: _shared/reelGate.ts. Everything else is 403.
 * Two locks: the run's key (REEL_RUN_KEY, 32 characters or more, made by the operator) and an open run (reel_runs, started in the console).
 * verify_jwt is false because the run's key is not a login token; nothing is read before both locks pass.
 * Logs: the rule's one word. Never an address, a caption, a number or a key.
 *
 *   POST /sign { path }                        one upload address for one reel file, today's captions PDF or today's two framed briefs
 *   POST /run/begin                            the runner is up
 *   POST /run/end { stage, outcomes, said }    the end, in the runner's words; kept in the database, never in a public log
 *   anything in gateRule                       passed on as it came, with this function's own key
 * What a run may make is the lane list the DATABASE stored when it was started, never what the runner says it was asked for.
 */
import { afterAnswer, wakeAlerts } from '../_shared/mailWake.ts';
import { RUN_STAGES, gateRule, readOutcomes, runKeyOk } from '../_shared/reelGate.ts';

const URL_ = Deno.env.get('SUPABASE_URL') ?? '', KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', RUN_KEY = Deno.env.get('REEL_RUN_KEY') ?? '';
const json = (status: number, payload: unknown) => new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const own = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
const rpc = (name: string, args: unknown) => fetch(`${URL_}/rest/v1/rpc/${name}`, { method: 'POST', headers: own, body: JSON.stringify(args) });
async function same(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([a, b].map(async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))));
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}
/** A reel already marked posted is never replaced: the mark and its time would go with it. */
async function posted(kind: string, date: string): Promise<boolean> {
  const r = await fetch(`${URL_}/rest/v1/marketing_reels?kind=eq.${kind}&reel_date=eq.${date}&select=status`, { headers: own });
  if (!r.ok) throw new Error('reel row not read');
  return ((await r.json()) as { status: string }[]).some(x => x.status === 'posted');
}

Deno.serve(async (req: Request) => {
  try {
    if (!URL_ || !KEY || !runKeyOk(RUN_KEY)) return json(503, { error: 'not set up' });
    const given = req.headers.get('apikey') || (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!given || !(await same(given, RUN_KEY))) return json(401, { error: 'no' });
    const opened = await rpc('reel_run_open', {}); if (!opened.ok) return json(503, { error: 'not set up' });
    const run = await opened.json() as string | null; if (!run) return json(403, { error: 'no run is open' });

    const at = new URL(req.url), path = at.pathname.replace(/^(\/functions\/v1)?\/reel-gate/, '');
    const text = req.method === 'GET' ? '' : await req.text();
    let body: unknown = null; if (text) { try { body = JSON.parse(text); } catch { return json(400, { error: 'bad request' }); } }
    if (req.method === 'POST' && path === '/run/begin') { await rpc('reel_run_mark', { p_id: run }); return json(200, { ok: true }); }
    if (req.method === 'POST' && path === '/run/end') {
      const b = (body ?? {}) as Record<string, unknown>, outcomes = readOutcomes(String(b.outcomes ?? '')), stage = (RUN_STAGES as readonly string[]).includes(String(b.stage)) ? String(b.stage) : 'setup';
      const ok = stage === 'done' && outcomes.some(o => o.status === 'built') && !outcomes.some(o => o.status === 'failed');
      const r = await rpc('reel_run_end', { p_id: run, p_ok: ok, p_stage: stage, p_outcomes: outcomes, p_said: String(b.said ?? '').slice(-6000) });
      if (!ok) afterAnswer(wakeAlerts(URL_, KEY));   // OPS-ALERTS-1: he is told at once
      return json(r.ok ? 200 : 502, { ok: r.ok });
    }

    const told = await fetch(`${URL_}/rest/v1/reel_runs?id=eq.${run}&select=lanes`, { headers: own });
    const lanes = told.ok ? ((await told.json()) as { lanes?: string[] }[])[0]?.lanes : null; if (!Array.isArray(lanes) || !lanes.length) return json(503, { error: 'run not read' });
    const a = gateRule(req.method, path, at.searchParams, body, new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), lanes);
    if (a.go === 'no') { console.warn(`[reel-gate] refused: ${a.why}`); return json(403, { error: `not allowed: ${a.why}` }); }
    if ((a.go === 'row' || (a.go === 'sign' && a.kind)) && await posted(a.kind!, a.date)) return json(409, { error: 'that reel is already posted' });
    if (a.go === 'sign') {
      const r = await fetch(`${URL_}/storage/v1/object/upload/sign/${a.bucket}/${a.path}`, { method: 'POST', headers: { ...own, 'x-upsert': a.keep ? 'false' : 'true' }, body: '{}' });
      if (a.keep && !r.ok && [400, 409].includes(r.status)) return json(409, { error: 'already exists' });   // the store says so before any upload
      const s = await r.json().catch(() => null) as { url?: string } | null;
      return r.ok && s?.url ? json(200, { url: `${URL_}/storage/v1${s.url}` }) : json(502, { error: 'no upload address' });
    }
    const pass = new Headers(own); for (const h of ['prefer', 'range', 'range-unit']) { const v = req.headers.get(h); if (v) pass.set(h, v); }
    const r = await fetch(`${URL_}${path}${at.search}`, { method: req.method, headers: pass, body: text || undefined });
    const out = new Headers({ 'Content-Type': r.headers.get('content-type') ?? 'application/json', 'Cache-Control': 'no-store' }); const range = r.headers.get('content-range'); if (range) out.set('content-range', range);
    return new Response(r.status === 204 ? null : await r.arrayBuffer(), { status: r.status, headers: out });
  } catch (e) { console.warn(`[reel-gate] ${(e as Error).name}`); return json(502, { error: 'failed' }); }
});
