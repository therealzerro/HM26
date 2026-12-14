/**
 * minimum-day-publish — MKT-97. Two jobs for scripts/run-minimum-day.sh:
 *
 *   tsx scripts/minimum-day-publish.ts posted <reel kind>
 *       exit 0 when today's (ET) reel of that kind is already marked posted,
 *       exit 3 when it is not. The runner uses it so a minimum-day press never
 *       rebuilds a reel that has gone out (re-publishing clears its posted mark).
 *
 *   printf '%s\n' "pro_brief|built|" … | tsx scripts/minimum-day-publish.ts publish <briefDir> [--dry]
 *       uploads the two brief PNGs found in <briefDir> to the marketing-reels
 *       bucket (briefs/<day>/…) and writes app_config.minimum_day_last — the
 *       row the Admin → Reels "Minimum day" card reads.
 *
 * Not an engine key. Service role from .env.backtest, same contract as publish-reels.
 */
import { config as loadEnv } from 'dotenv';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MINIMUM_DAY_KEY, briefStoragePath, parseMinimumOutcomes, type MinimumDaySummary } from '../lib/minimumDay';

loadEnv({ path: '.env.backtest' });
const BUCKET = 'marketing-reels';
const URL_ = (process.env.SUPABASE_URL ?? '').replace(/\/$/, '');
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const todayET = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

async function posted(kind: string): Promise<void> {
  const day = todayET();
  const r = await fetch(`${URL_}/rest/v1/marketing_reels?select=posted_at&kind=eq.${encodeURIComponent(kind)}&reel_date=eq.${day}&posted_at=not.is.null&limit=1`, { headers: H });
  if (!r.ok) { console.error(`[minimum-day] marketing_reels read → HTTP ${r.status}`); process.exit(2); }
  const rows = (await r.json()) as unknown[];
  process.exit(rows.length > 0 ? 0 : 3);
}

async function publish(dir: string, dry: boolean): Promise<void> {
  const day = todayET();
  const items = parseMinimumOutcomes(readFileSync(0, 'utf8'));
  const TIER: Record<string, string> = { pro_brief: 'pro_framed', free_brief: 'free_framed' };
  for (const it of items) {
    const tier = TIER[it.kind];
    if (!tier || it.status !== 'built') continue;
    const file = join(dir, `hm-brief-${tier}-${day}.png`);
    if (!existsSync(file)) { it.status = 'failed'; it.why = 'image file missing after the render'; continue; }
    // Ledger 2026-12-14: a Pro Brief never goes to the public bucket. A later-state brief can
    // show a board's numbers before its draws, and that bucket is readable by address.
    // The image stays where it was rendered; the summary says so.
    if (it.kind === 'pro_brief') { it.why = 'built; not uploaded (Pro Briefs are never put in public storage). Take it from the machine that rendered it.'; continue; }
    const path = briefStoragePath(it.kind as 'pro_brief' | 'free_brief', day);
    if (dry) { it.url = `${URL_}/storage/v1/object/public/${BUCKET}/${path}`; continue; }
    const up = await fetch(`${URL_}/storage/v1/object/${BUCKET}/${path}`, {
      method: 'POST',
      headers: { ...H, 'Content-Type': 'image/png', 'x-upsert': 'true', 'cache-control': 'max-age=60' },
      body: new Uint8Array(readFileSync(file)),
    });
    if (!up.ok) { it.status = 'failed'; it.why = `upload → HTTP ${up.status}`; continue; }
    // The file is replaced on a second press the same day; the stamp defeats the cache.
    it.url = `${URL_}/storage/v1/object/public/${BUCKET}/${path}?t=${Date.now()}`;
    console.log(`  ↑ ${path}`);
  }
  const summary: MinimumDaySummary = { v: 1, day_et: day, finished_at: new Date().toISOString(), items };
  if (dry) { console.log(JSON.stringify(summary, null, 2)); return; }
  const res = await fetch(`${URL_}/rest/v1/app_config?on_conflict=key`, {
    method: 'POST',
    headers: { ...H, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key: MINIMUM_DAY_KEY, value: JSON.stringify(summary) }),
  });
  if (!res.ok) { console.error(`[minimum-day] app_config upsert → HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`); process.exit(1); }
  console.log(`[minimum-day] ${MINIMUM_DAY_KEY} written · ` + items.map(i => `${i.kind} ${i.status}`).join(' · '));
  if (items.some(i => i.status === 'failed')) process.exitCode = 1;
}

(async () => {
  const [cmd, arg] = process.argv.slice(2).filter(a => !a.startsWith('--'));
  if (!URL_ || !KEY) { console.error('[minimum-day] Missing .env.backtest credentials.'); process.exit(2); }
  if (cmd === 'posted' && arg) return posted(arg);
  if (cmd === 'publish' && arg) return publish(arg, process.argv.includes('--dry'));
  console.error('Usage: minimum-day-publish.ts posted <kind> | publish <briefDir> [--dry]');
  process.exit(2);
})().catch((e) => { console.error('[minimum-day]', e); process.exit(1); });
