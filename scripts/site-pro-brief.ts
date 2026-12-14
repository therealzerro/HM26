/**
 * MKT-108 — keeps the "What members got on {date}" block on /pro/ current.
 *
 * The site build shows the newest Pro Brief it finds in storage for a day whose
 * three boards have ALL passed public release. The storage bucket is public, so
 * a brief must not be put there before that. Two steps, both run by hand or at
 * the end of the daily reel run (never on a timer):
 *
 *   hold      render TODAY's Pro Brief into assets/marketing/brief_today/
 *             (gitignored, this machine only). Nothing is uploaded.
 *   store     put TODAY's held brief in the private table the /pro/ page reads
 *             (site_private_briefs, service role only), but ONLY while it is
 *             still the morning brief: none of today's draws stored yet, so all
 *             18 numbers are on it. Otherwise nothing is stored and the reason
 *             is logged. Never fails a run: every error ends in a logged reason.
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

export type StoreDecision = { store: true } | { store: false; reason: string };
/** Pure: may today's held brief be stored as the morning brief? */
export function storeDecision(o: { heldToday: boolean; drawsStoredToday: number | null; bytes: number }): StoreDecision {
  if (!o.heldToday) return { store: false, reason: "no Pro Brief was held for today" };
  if (o.drawsStoredToday === null) return { store: false, reason: "could not read today's results, so the brief's state is unknown" };
  if (o.drawsStoredToday > 0) return { store: false, reason: `today's draws were already stored (${o.drawsStoredToday}), so this is not the morning brief` };
  if (o.bytes < 1000 || o.bytes > 4_000_000) return { store: false, reason: `the image is ${o.bytes} bytes, outside what the store accepts` };
  return { store: true };
}

/** Best effort by construction: returns a line to print, never throws. The outcome is also written to audit_logs for Admin. */
export async function storeMorningBrief(now = new Date()): Promise<string> {
  const day = now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  let outcome = 'not stored: unknown error';
  let url: string | undefined, key: string | undefined;
  try {
    loadEnv({ path: '.env.backtest' });
    url = process.env.SUPABASE_URL?.replace(/\/$/, ''); key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return 'not stored: no storage credentials on this machine';
    const h = { apikey: key, Authorization: `Bearer ${key}` };
    const file = join(HOLD_DIR, `hm-brief-pro_framed-${day}.png`);
    const held = existsSync(file);
    const png = held ? readFileSync(file) : Buffer.alloc(0);
    let draws: number | null = null;
    try {
      const r = await fetch(`${url}/rest/v1/histories?date_et=eq.${day}&jurisdiction=not.is.null&select=id&limit=1`, { headers: h, signal: AbortSignal.timeout(20000) });
      if (r.ok) draws = ((await r.json()) as unknown[]).length;
    } catch { /* unknown state: decision below refuses */ }
    const d = storeDecision({ heldToday: held, drawsStoredToday: draws, bytes: png.length });
    if (!d.store) outcome = `not stored: ${d.reason}`;
    else {
      const up = await fetch(`${url}/rest/v1/site_private_briefs?on_conflict=board_date`, {
        method: 'POST', headers: { ...h, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify({ board_date: day, png: '\\x' + png.toString('hex'), variant: 'pro_framed' }), signal: AbortSignal.timeout(60000),
      });
      outcome = up.ok ? `stored the morning Pro Brief for ${day}` : `not stored: the database answered HTTP ${up.status}`;
    }
  } catch (e) { outcome = `not stored: ${String((e as Error)?.message ?? e).slice(0, 160)}`; }
  try {
    if (url && key) await fetch(`${url}/rest/v1/audit_logs`, {
      method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ actor_id: null, action: 'pro_brief_store', target: day, payload_meta: { outcome } }), signal: AbortSignal.timeout(15000),
    });
  } catch { /* the log line is best effort too */ }
  return outcome;
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'hold') {
    execFileSync('npx', ['tsx', 'scripts/render-social-brief.ts', HOLD_DIR, '--tiers=pro_framed'], { stdio: 'inherit' });
    console.log(`[pro-brief] held in ${HOLD_DIR} (not uploaded; released after all three boards are public)`);
    return;
  }
  if (cmd === 'store') { console.log(`[pro-brief] ${await storeMorningBrief()}`); return; }
  if (cmd !== 'release') { console.error('Usage: site-pro-brief.ts hold | store | release [--dry]'); process.exit(1); }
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
