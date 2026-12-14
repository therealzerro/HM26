/**
 * MKT-108 — keeps the "What members got yesterday" block on /pro/ current.
 *
 * The site build shows the newest Pro Brief it finds in storage for a day whose
 * three boards have ALL passed public release. The storage bucket is public, so
 * a brief must not be put there before that. Two steps, both run by hand or at
 * the end of the daily reel run (never on a timer):
 *
 *   hold      render TODAY's Pro Brief into assets/marketing/brief_today/
 *             (gitignored, this machine only). Nothing is uploaded.
 *   release   upload each held brief whose day is fully released and is not in
 *             storage yet. `--dry` lists what it would upload.
 *
 * Usage: npm run site:pro-brief -- hold | release [--dry]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';
import { briefDays } from '../site/build';
import { briefStoragePath } from '../lib/minimumDay';

const HOLD_DIR = resolve('assets/marketing/brief_today');
const BUCKET = 'marketing-reels';
const NAME = /^hm-brief-pro_framed-(\d{4}-\d{2}-\d{2})\.png$/;

/** Held days that may be uploaded now: fully released, newest first. Pure. */
export function releasable(heldDays: string[], now: Date, lookback = 7): string[] {
  const ok = new Set(briefDays(now, lookback));
  return [...new Set(heldDays)].filter(d => ok.has(d)).sort().reverse();
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'hold') {
    execFileSync('npx', ['tsx', 'scripts/render-social-brief.ts', HOLD_DIR, '--tiers=pro_framed'], { stdio: 'inherit' });
    console.log(`[pro-brief] held in ${HOLD_DIR} (not uploaded; released after all three boards are public)`);
    return;
  }
  if (cmd !== 'release') { console.error('Usage: site-pro-brief.ts hold | release [--dry]'); process.exit(1); }
  const dry = rest.includes('--dry');
  const held = existsSync(HOLD_DIR) ? readdirSync(HOLD_DIR).map(f => NAME.exec(f)?.[1]).filter((d): d is string => !!d) : [];
  const days = releasable(held, new Date());
  if (!days.length) { console.log('[pro-brief] nothing to release (no held brief for a fully released day)'); return; }
  loadEnv({ path: '.env.backtest' });
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) { console.error('[pro-brief] no storage credentials on this machine; nothing uploaded'); process.exit(2); }
  for (const d of days) {
    const path = briefStoragePath('pro_brief', d);
    const pub = `${url}/storage/v1/object/public/${BUCKET}/${path}`;
    if ((await fetch(pub, { method: 'HEAD' })).ok) { console.log(`[pro-brief] ${d} already in storage`); continue; }
    if (dry) { console.log(`[pro-brief] would upload ${d}`); continue; }
    const up = await fetch(`${url}/storage/v1/object/${BUCKET}/${path}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'image/png', 'x-upsert': 'false', 'cache-control': 'max-age=3600' },
      body: new Uint8Array(readFileSync(join(HOLD_DIR, `hm-brief-pro_framed-${d}.png`))),
    });
    console.log(up.ok ? `[pro-brief] uploaded ${d}` : `[pro-brief] ${d} upload failed: HTTP ${up.status}`);
    if (!up.ok) process.exitCode = 3;
  }
}

if (require.main === module) main().catch(e => { console.error('[pro-brief]', String(e?.message ?? e)); process.exit(1); });
