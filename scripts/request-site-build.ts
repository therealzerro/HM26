/**
 * MKT-107 R3 — ask for a search-site build at the end of an operator-started
 * job (reel run, minimum day, CLI import). Usage:
 *
 *   npx tsx scripts/request-site-build.ts "reel run"
 *
 * It calls the site-publish edge function with the service role from
 * .env.backtest (same contract as reel-run-summary). BEST EFFORT: it always
 * exits 0, so it can never change the result of the job that called it.
 * Operator-started only; nothing schedules this (OPS-01).
 */
import { config as loadEnv } from 'dotenv';

loadEnv({ path: '.env.backtest' });

export async function requestSiteBuild(reason: string): Promise<string> {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const svc = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !svc) return 'site build not requested: no .env.backtest credentials';
  try {
    const res = await fetch(`${url}/functions/v1/site-publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: svc, Authorization: `Bearer ${svc}` },
      body: JSON.stringify({ action: 'start', reason }),
      signal: AbortSignal.timeout(30000),
    });
    const text = (await res.text()).slice(0, 200);
    return res.ok ? `site build requested (${reason})` : `site build not requested: ${res.status} ${text}`;
  } catch (e) {
    return `site build not requested: ${String((e as Error)?.message ?? e)}`;
  }
}

if (require.main === module) {
  requestSiteBuild(process.argv[2] ?? 'script').then(m => { console.log(`[site] ${m}`); process.exit(0); });
}
