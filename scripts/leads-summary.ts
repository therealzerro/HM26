/**
 * MKT-109 — the operator's view of the web lead list: counts by day, by state and by source tag.
 *   npm run leads:summary            (last 30 days for the by-day table)
 *   npm run leads:summary -- --days 90
 * Counts only: it calls public.web_leads_summary and never reads an address. Operator-only:
 * it needs the service-role key from .env.backtest / the environment. Nothing here writes or sends.
 */
import { existsSync, readFileSync } from 'fs';

function env(k: string): string {
  if (process.env[k]) return process.env[k] as string;
  for (const f of ['.env.backtest', '.env']) {
    if (!existsSync(f)) continue;
    const m = new RegExp(`^${k}=(.*)$`, 'm').exec(readFileSync(f, 'utf8'));
    if (m) return m[1].trim().replace(/^["']|["']$/g, '');
  }
  return '';
}
export interface SummaryRow { kind: string; key: string; n: number }
export function formatSummary(rows: SummaryRow[], days: number): string {
  const of = (k: string) => rows.filter(r => r.kind === k);
  const table = (title: string, rs: SummaryRow[], byKey = false) => {
    const sorted = [...rs].sort((a, b) => (byKey ? (a.key < b.key ? 1 : -1) : b.n - a.n || (a.key < b.key ? -1 : 1)));
    return [title, ...(sorted.length ? sorted.map(r => `  ${r.key.padEnd(22)} ${String(r.n).padStart(6)}`) : ['  (none)'])].join('\n');
  };
  return [`WEB LEADS — total ${of('total')[0]?.n ?? 0}`, table(`By day (last ${days} days, Eastern)`, of('day'), true), table('By state or province', of('stream')), table('By source tag (?src=)', of('source_tag')), table('By page', of('source_page'))].join('\n\n');
}

if (require.main === module) (async () => {
  const i = process.argv.indexOf('--days');
  const days = i > 0 ? Math.max(1, Math.min(365, Number(process.argv[i + 1]) || 30)) : 30;
  const url = env('SUPABASE_URL') || env('EXPO_PUBLIC_SUPABASE_URL'); const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) { console.error('No Supabase URL / service-role key (.env.backtest).'); process.exit(2); }
  const r = await fetch(`${url}/rest/v1/rpc/web_leads_summary`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_days: days }) });
  if (!r.ok) { console.error(`web_leads_summary answered ${r.status}${r.status === 404 ? ' — the MKT-109 migration is not applied yet.' : ''}`); process.exit(1); }
  console.log(formatSummary(await r.json() as SummaryRow[], days));
})();
