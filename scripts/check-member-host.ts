/**
 * MKT-108 M5 stage 4 — outside checks on the member host (Ledger conditions 2 and 4).
 *
 *   npx tsx scripts/check-member-host.ts https://<project>.pages.dev
 *
 * Reads only. Signs nobody in. For a signed-out visitor it checks:
 *   1. noindex header on the page and on the script;
 *   2. /, /track-record, /admin and a made-up address all end on the sign-in
 *      page, with ZERO requests to anything but the host's own files
 *      (no board, result, account or sign-in request of any kind);
 *   3. first load on a phone profile at fast 4G (9 Mbps, 60 ms) and slow 4G
 *      (1.6 Mbps, 150 ms), 4x slower processor, empty cache, two runs each:
 *      first paint and the moment the sign-in heading is readable. Target 3 s.
 * Exits 1 if 1 or 2 fails. The load times are reported, not enforced.
 */
import { chromium, devices } from 'playwright';

const base = (process.argv[2] ?? '').replace(/\/+$/, '');
if (!/^https?:\/\//.test(base)) { console.error('usage: check-member-host.ts <address>'); process.exit(2); }
const origin = new URL(base).origin;
const HEADING = 'Sign in to HitMaster ZK6';
const PATHS = ['/', '/track-record', '/admin', '/no-such-page-7c1e'];
const NETS = [
  { name: 'Fast 4G', down: 9_000_000 / 8, up: 9_000_000 / 8, latency: 60 },
  { name: 'Slow 4G', down: 1_600_000 / 8, up: 750_000 / 8, latency: 150 },
];
let bad = 0;
const fail = (m: string) => { bad++; console.log(`✗ ${m}`); };

(async () => {
  // 1. noindex
  for (const p of ['/', '/sign-in']) {
    const r = await fetch(base + p, { redirect: 'follow' });
    const h = r.headers.get('x-robots-tag') ?? '';
    if (/noindex/i.test(h)) console.log(`✓ noindex  ${p}  (HTTP ${r.status}, X-Robots-Tag: ${h})`);
    else fail(`noindex header missing on ${p} (HTTP ${r.status})`);
  }

  const browser = await chromium.launch();

  // 2. signed-out visits
  for (const p of PATHS) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const outside: string[] = []; const all: string[] = [];
    page.on('request', q => { const u = q.url(); if (u.startsWith('data:') || u.startsWith('blob:')) return; all.push(u); if (new URL(u).origin !== origin) outside.push(`${q.method()} ${u.split('?')[0]}`); });
    let ok = true, why = '';
    try {
      await page.goto(base + p, { waitUntil: 'load', timeout: 60_000 });
      await page.getByText(HEADING).first().waitFor({ timeout: 30_000 });
      await page.waitForTimeout(3000); // anything late
    } catch (e: any) { ok = false; why = String(e?.message ?? e).split('\n')[0]; }
    const at = new URL(page.url()).pathname;
    const script = all.find(u => /entry-.*\.js/.test(u));
    if (script && p === '/') {
      const h = (await (await fetch(script)).headers.get('x-robots-tag')) ?? '';
      if (/noindex/i.test(h)) console.log(`✓ noindex  script`); else fail('noindex header missing on the script');
    }
    if (!ok) fail(`${p}: sign-in page not shown (${why}); ended on ${at}`);
    else if (at !== '/sign-in') fail(`${p}: ended on ${at}, not /sign-in`);
    else if (outside.length) fail(`${p}: ${outside.length} request(s) left the host: ${[...new Set(outside)].slice(0, 5).join(' | ')}`);
    else console.log(`✓ signed out  ${p}  → /sign-in, ${all.length} requests, 0 outside the host`);
    await ctx.close();
  }

  // 3. first load
  console.log('\nFirst load, signed out, phone profile, 4x slower processor, empty cache (target 3.0 s):');
  for (const net of NETS) {
    for (let run = 1; run <= 2; run++) {
      const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
      await cdp.send('Network.emulateNetworkConditions', { offline: false, downloadThroughput: net.down, uploadThroughput: net.up, latency: net.latency });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      let bytes = 0, n = 0;
      cdp.on('Network.loadingFinished', (e: any) => { bytes += e.encodedDataLength; n++; });
      const t0 = Date.now();
      let readable = 'not reached in 90 s';
      try {
        await page.goto(base + '/', { waitUntil: 'commit', timeout: 90_000 });
        await page.getByText(HEADING).first().waitFor({ timeout: 90_000 - (Date.now() - t0) });
        readable = `${((Date.now() - t0) / 1000).toFixed(1)} s`;
      } catch { /* reported */ }
      const fcp = await page.evaluate(() => (performance.getEntriesByName('first-contentful-paint')[0] as any)?.startTime ?? null).catch(() => null);
      console.log(`  ${net.name}, run ${run}: first paint ${fcp == null ? 'none' : (fcp / 1000).toFixed(1) + ' s'}, sign-in readable ${readable}, ${(bytes / 1e6).toFixed(2)} MB, ${n} requests`);
      await ctx.close();
    }
  }
  await browser.close();
  console.log(bad ? `\n✗ ${bad} check(s) failed` : '\n✓ noindex and signed-out checks passed');
  process.exit(bad ? 1 : 0);
})();
