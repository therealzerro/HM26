// MKT-82 (2026-10-10) — headless capture of the SOCIAL BRIEF PNGs exactly as
// the Admin → 🎬 Reels "📰 Social brief — PNG" button produces them.
//
// Drives the live app (dev server on :8081, same rig as render-allday-body)
// with the admin role set, opens the brief exporter, taps each tier and saves
// the download the app itself produced — so what lands here IS the capture
// path (buildSocialBrief → lintBrief → fit assert → html-to-image ×2), not a
// replica. A refused tier (lint BLOCK / layout defect) is reported with the
// app's own message and exits 1.
//
// Usage: tsx scripts/render-social-brief.ts [outDir] [--tiers=pro_framed,…] [--frame=point|present]
//        tsx scripts/render-social-brief.ts [outDir] --weekly [--tiers=wk_pro,…]   (MKT-83 Sunday receipts row)
//   outDir default: assets/marketing/brief_previews (gitignored? no — commit
//   deliberately or point it at a scratch dir).

import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

const BASE = process.env.HM_BASE ?? 'http://localhost:8081';
const args = process.argv.slice(2);
const OUT = resolve(args.find(a => !a.startsWith('--')) ?? 'assets/marketing/brief_previews');
const WEEKLY = args.includes('--weekly');
const TIERS = (args.find(a => a.startsWith('--tiers='))?.slice(8) ?? (WEEKLY ? 'wk_pro,wk_free,wk_public,wk_pro_classic,wk_free_classic,wk_public_classic' : 'pro_framed,free_framed,public_framed,pro_classic,free_classic,public_classic')).split(',');
// Per-frame override (operator ruling 10/10: lives here, not on the Reels page):
//   --frame=point | --frame=present   → the exporter reads ?hmframe=<key> on web.
const FRAME = args.find(a => a.startsWith('--frame='))?.slice(8) ?? '';
// --day=YYYY-MM-DD: draw that day's brief as it stood at 5:00 AM ET (BRIEF-2, for before/after pictures). The page's own clock is set; nothing is written.
const DAY = args.find(a => a.startsWith('--day='))?.slice(6) ?? '';
const LABEL: Record<string, string> = { wk_pro: '💎 Pro', wk_free: '👥 Free', wk_public: '📡 Public', wk_pro_classic: '🗂 Pro · classic', wk_free_classic: '🗂 Free · classic', wk_public_classic: '🗂 Public · classic', pro: '💎 Pro', pro_framed: '🖼 Pro · framed', free_framed: '🖼 Free · framed', public_framed: '🖼 Public · framed', free_classic: '🗂 Free · classic', public_classic: '🗂 Public · classic', pro_point: '🖼 Pro · point', pro_present: '🖼 Pro · present', pro_classic: '🗂 Pro · classic', free: '👥 Free', public: '📡 Public' };

function todayET(): string {
  if (DAY) return DAY;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 1, colorScheme: 'dark', acceptDownloads: true });
  const page = await ctx.newPage();
  // Dates are moved back by a whole number of milliseconds and go on ticking: a frozen clock stops the app's own waits.
  if (DAY) await page.addInitScript({ content: `(function(){var D=Date,off=${Date.now() - Date.parse(`${DAY}T10:00:00Z`)};function S(){return arguments.length?new D(...arguments):new D(D.now()-off)}S.prototype=D.prototype;S.now=function(){return D.now()-off};S.parse=D.parse;S.UTC=D.UTC;window.Date=S})()` });
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('user', JSON.stringify({ id: 'default', role: 'admin' }));
      window.localStorage.setItem('hm:theme-mode', 'dark');
      window.localStorage.setItem('onboarding_complete', 'true');
    } catch {}
  });
  page.on('console', m => { if (m.type() === 'error') console.log('[page]', m.text().slice(0, 200)); });
  await page.goto(BASE + '/brief-capture' + (FRAME ? `?hmframe=${encodeURIComponent(FRAME)}` : ''), { waitUntil: 'networkidle', timeout: 240_000 });
  const toggle = page.getByText(WEEKLY ? '🧾 Sunday receipts — PNG' : '📰 Social brief — PNG', { exact: false }).first();
  await toggle.waitFor({ timeout: 120_000 });
  await toggle.click();

  const results: Record<string, { file?: string; message: string; ok: boolean }> = {};
  for (const key of TIERS) {
    // the weekly row is mounted BELOW the daily one; scope the button to its card
    const scope = WEEKLY ? page.locator('text=🧾 Sunday receipts — PNG').locator('xpath=ancestor::*[contains(@style,"padding")][1]') : page;
    const btn = (WEEKLY ? page.getByText(LABEL[key], { exact: false }).last() : page.getByText(LABEL[key], { exact: false }).first());
    void scope;
    await btn.waitFor({ timeout: 30_000 });
    const dl = page.waitForEvent('download', { timeout: 120_000 }).catch(() => null);
    await btn.click();
    // The exporter's status line ends in ✅ (saved) or ❌ (refused/failed).
    const status = WEEKLY ? page.getByText(/^(✅|❌)/).last() : page.getByText(/^(✅|❌)/).first();
    await status.waitFor({ timeout: 120_000 });
    const message = (await status.textContent()) ?? '';
    const ok = message.startsWith('✅');
    let file: string | undefined;
    if (ok) {
      const d = await dl;
      if (d) {
        file = join(OUT, `${WEEKLY ? 'hm-receipts' : 'hm-brief'}-${key}${FRAME ? `-${FRAME}` : ''}-${todayET()}.png`);
        await d.saveAs(file);
      }
    } else { await dl; }
    results[key] = { file, message: message.trim(), ok };
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${key}: ${message.trim()}${file ? ` → ${file}` : ''}`);
    // let the exporter settle before the next tier (it clears render state in finally)
    await page.waitForTimeout(800);
  }
  writeFileSync(join(OUT, `${WEEKLY ? 'receipts' : 'brief'}_capture_${todayET()}.json`), JSON.stringify(results, null, 2));
  await browser.close();
  if (Object.values(results).some(r => !r.ok)) process.exit(1);
}

main().catch(e => { console.error('ABORT:', e?.message ?? e); process.exit(1); });
