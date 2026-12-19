/**
 * The day's two framed social briefs, Pro and Free, for the console's Reels page (the operator, 12/18 10:05 PM: "framed only").
 *   npx tsx scripts/operator-briefs.ts        render both from the app on :8081 and store them (private store `operator-briefs`)
 * Started by the daily reel run, on the operator's machine or on GitHub; never by a timer. Best effort: it never changes a run's result.
 * The app's own exporter draws them (scripts/render-social-brief.ts), so its word check and fit check stand.
 * The morning picture is kept: once a draw of today is stored, a brief already made today is left as it is.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config as loadEnv } from 'dotenv';
import { putReelFile } from './reel-upload';

export const BRIEF_BUCKET = 'operator-briefs';
export const BRIEF_TIERS = ['pro', 'free'] as const;
export const briefPath = (day: string, tier: (typeof BRIEF_TIERS)[number]) => `${day.replace(/-/g, '')}/${tier}.png`;
const PNG = [0x89, 0x50, 0x4e, 0x47];
/** Pure: is this picture fit to store? */
export const fit = (b: Uint8Array): boolean => b.length > 20_000 && b.length < 8_000_000 && PNG.every((x, i) => b[i] === x);

async function main(): Promise<void> {
  loadEnv({ path: '.env.backtest' });
  const url = process.env.SUPABASE_URL?.replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) { console.log('[briefs] no storage credentials here; nothing made'); return; }
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const h = { apikey: key, Authorization: `Bearer ${key}` };
  const r = await fetch(`${url}/rest/v1/histories?date_et=eq.${day}&jurisdiction=not.is.null&select=id&limit=1`, { headers: h, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) { console.log(`[briefs] today's results could not be read (HTTP ${r.status}); nothing made`); return; }
  const drawn = ((await r.json()) as unknown[]).length > 0;
  const dir = mkdtempSync(join(tmpdir(), 'hm-briefs-'));
  try {
    try { execFileSync('npx', ['tsx', 'scripts/render-social-brief.ts', dir, '--tiers=pro_framed,free_framed'], { stdio: 'inherit', timeout: 8 * 60_000 }); }
    catch { console.log('[briefs] one or both were refused or did not draw; whatever was made is stored'); }
    for (const tier of BRIEF_TIERS) {
      const file = join(dir, `hm-brief-${tier}_framed-${day}.png`);
      if (!existsSync(file)) { console.log(`[briefs] ${tier}: not made`); continue; }
      const body = new Uint8Array(readFileSync(file));
      if (!fit(body)) { console.log(`[briefs] ${tier}: not a whole picture; not stored`); continue; }
      try { await putReelFile({ url, key, bucket: BRIEF_BUCKET, path: briefPath(day, tier), type: 'image/png', body, keep: drawn }); console.log(`[briefs] ${tier}: stored`); }
      catch (e) { console.log(`[briefs] ${tier}: ${/HTTP 409|already exists|Duplicate/i.test((e as Error).message) ? "the morning's picture was kept" : (e as Error).message.slice(0, 160)}`); }
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
if (require.main === module) main().catch(e => console.log('[briefs]', String((e as Error)?.message ?? e).slice(0, 200)));   // exit 0: best effort
