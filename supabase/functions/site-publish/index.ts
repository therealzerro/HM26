/**
 * site-publish — Supabase Edge Function (MKT-107 R3, 2026-12-14)
 *
 * Starts the `site-deploy` GitHub Actions workflow (build the search site,
 * lint it, upload it to Cloudflare Pages) and reports the newest run's state.
 *
 * OPERATOR-TRIGGERED ONLY (OPS-01): it is called by the "Publish site" button
 * in Admin and by the operator's own hand-off log taps. Do not point a cron,
 * webhook or scheduler at it.
 *
 * It carries no site content and no board: the workflow reads the
 * site_public_* views itself, and those views hold the release times.
 *
 * Auth: X-Admin-Key (Admin app) or the service-role key as the bearer (repo scripts).
 * Secrets: ADMIN_OPS_KEY, REEL_GH_TOKEN (the same fine-grained token the reel
 *          button uses: Actions read+write on the repo), optional REEL_GH_REPO
 *          / REEL_GH_REF.
 *
 * POST body: { action: 'status' | 'start'; reason?: string }
 *   status → { configured, run: Run | null }
 *   start  → dispatches and returns { started: true }. A press while a build
 *            is running is queued by the workflow's own concurrency group.
 */

const ADMIN_OPS_KEY = Deno.env.get('ADMIN_OPS_KEY') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const GH_TOKEN = Deno.env.get('REEL_GH_TOKEN') ?? '';
const GH_REPO = Deno.env.get('REEL_GH_REPO') ?? 'therealzerro/HM26';
const GH_REF = Deno.env.get('REEL_GH_REF') ?? 'main';
const GH_WORKFLOW = 'site-deploy.yml';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-admin-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

function gh(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`https://api.github.com/repos/${GH_REPO}${path}`, {
    ...init,
    headers: {
      Authorization: 'Bearer ' + GH_TOKEN,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'site-publish-edge',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
}

async function latestRun() {
  const res = await gh(`/actions/workflows/${GH_WORKFLOW}/runs?per_page=1&event=workflow_dispatch`);
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const r = (await res.json())?.workflow_runs?.[0];
  if (!r) return null;
  return { id: r.id, run_number: r.run_number, status: r.status, conclusion: r.conclusion ?? null, created_at: r.created_at, updated_at: r.updated_at, html_url: r.html_url };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json(405, { error: 'POST only' });

  // Two callers: the Admin app (X-Admin-Key) and the repo's own scripts at the
  // end of a reel run or a CLI import (service-role bearer, from .env.backtest).
  const adminKey = req.headers.get('x-admin-key') ?? '';
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const byAdmin = !!ADMIN_OPS_KEY && adminKey === ADMIN_OPS_KEY;
  const byScript = !!SERVICE_KEY && bearer === SERVICE_KEY;
  if (!byAdmin && !byScript) return json(401, { error: 'unauthorized' });

  let payload: { action?: string; reason?: string };
  try { payload = await req.json(); } catch { return json(400, { error: 'invalid JSON body' }); }

  if (!GH_TOKEN) {
    if (payload.action === 'status') return json(200, { configured: false, run: null });
    return json(503, { error: 'site-publish is not set up: REEL_GH_TOKEN secret missing (run scripts/setup-reel-button.sh)' });
  }

  try {
    if (payload.action === 'status') return json(200, { configured: true, run: await latestRun() });
    if (payload.action === 'start') {
      const reason = String(payload.reason ?? 'button').replace(/[^a-z0-9 _:-]/gi, '').slice(0, 60) || 'button';
      const res = await gh(`/actions/workflows/${GH_WORKFLOW}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: GH_REF, inputs: { reason } }) });
      if (res.status !== 204) return json(502, { error: `GitHub dispatch ${res.status}: ${(await res.text()).slice(0, 300)}` });
      return json(200, { started: true, reason });
    }
    return json(400, { error: 'action must be status or start' });
  } catch (e) {
    return json(502, { error: String((e as Error)?.message ?? e) });
  }
});
