/**
 * reel-run-summary — MKT-94 (Ledger ruling 2026-12-12).
 *
 * The daily runner no longer stops at the first failure, and the public cuts
 * are skipped rather than fatal. That only works if nothing is skipped
 * SILENTLY: a quietly missing public cut is a quiet zero-public day. This
 * writes the run's outcomes to one row, `app_config.reel_last_run_summary`,
 * which Admin → Reels reads and shows as a banner (ReelRunSummaryBanner).
 *
 * Not an engine key: nothing in engines/, lib/engineCore or compute-slate
 * reads it. Service role from .env.backtest, same contract as publish-reels.
 *
 * Usage (from run-daily-reels.sh):
 *   printf '%s\n' "kind|built|" "kind|skipped|why" … | tsx scripts/reel-run-summary.ts <runStamp> <from> [--dry] [--key=<app_config key>]
 */
import { config as loadEnv } from 'dotenv';
import { readFileSync } from 'node:fs';

loadEnv({ path: '.env.backtest' });

export const RUN_SUMMARY_KEY = 'reel_last_run_summary';
export type RunOutcomeStatus = 'built' | 'skipped' | 'failed';
export interface RunOutcome { kind: string; status: RunOutcomeStatus; why: string }
export interface RunSummary {
  v: 1;
  run: string;          // runner stamp, YYYYMMDD_HHMMSS (machine local)
  day_et: string;       // YYYY-MM-DD, the ET day the run finished on
  finished_at: string;  // ISO
  from: string;         // first kind of the run (a --from resume is partial)
  outcomes: RunOutcome[];
}

export function parseOutcomes(text: string): RunOutcome[] {
  return text.split('\n').map(l => l.trim()).filter(Boolean).flatMap((l) => {
    const [kind, status, ...rest] = l.split('|');
    if (!kind || (status !== 'built' && status !== 'skipped' && status !== 'failed')) return [];
    return [{ kind, status, why: rest.join('|').trim() }];
  });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const [run, from] = args.filter(a => !a.startsWith('--'));
  const DRY = args.includes('--dry');
  const key = args.find(a => a.startsWith('--key='))?.slice('--key='.length) || RUN_SUMMARY_KEY;
  if (!run) { console.error('Usage: tsx scripts/reel-run-summary.ts <runStamp> <from> [--dry]  (outcomes on stdin)'); process.exit(1); }
  const outcomes = parseOutcomes(readFileSync(0, 'utf8'));
  const summary: RunSummary = {
    v: 1,
    run,
    day_et: new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }),
    finished_at: new Date().toISOString(),
    from: from || 'verify',
    outcomes,
  };
  if (DRY) { console.log(JSON.stringify(summary, null, 2)); return; }
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const svc = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !svc) { console.error('[reel-run-summary] Missing .env.backtest credentials.'); process.exit(1); }
  const res = await fetch(`${url}/rest/v1/app_config?on_conflict=key`, {
    method: 'POST',
    headers: { apikey: svc, Authorization: `Bearer ${svc}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key, value: JSON.stringify(summary) }),
  });
  if (!res.ok) { console.error(`[reel-run-summary] app_config upsert → HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`); process.exit(1); }
  const n = (s: RunOutcomeStatus) => outcomes.filter(o => o.status === s).length;
  console.log(`[reel-run-summary] ${key} written · built ${n('built')} · skipped ${n('skipped')} · failed ${n('failed')}`);
}

if (require.main === module) main().catch((e) => { console.error('[reel-run-summary]', e); process.exit(1); });
