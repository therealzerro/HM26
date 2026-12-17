/**
 * The admin Reels screen at 390, SAMPLE rows only, from a running dev server (npm run start).
 *   npx tsx scripts/reels-screen-shots.ts <out>
 * Every call to the server is answered here: nothing is read, written or started, and no real key is used.
 */
import { mkdirSync } from 'fs';
import { join } from 'path';
import { chromium } from 'playwright';

const out = process.argv[2]; if (!out) { console.error('usage: reels-screen-shots.ts <out>'); process.exit(1); }
const BASE = process.env.SHOT_BASE ?? 'http://localhost:8081';
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const run = (running: boolean) => ({ id: 1, run_number: 1, status: running ? 'in_progress' : 'completed', conclusion: running ? null : 'success', created_at: ago(12), updated_at: ago(2), html_url: 'https://example.com' });
const reel = (id: number, kind: string, posted: boolean) => ({ id, kind, reel_date: day, video_path: `${kind}.mp4`, sheet_path: null, caption: 'Sample caption', status: posted ? 'posted' : 'ready', posted_at: posted ? ago(30) : null, created_at: ago(60), updated_at: ago(60) });

(async () => {
  mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  for (const running of [false, true]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, colorScheme: 'dark' });
    await ctx.addInitScript(() => { try { localStorage.setItem('user', JSON.stringify({ id: 'default', role: 'admin' })); localStorage.setItem('hm:theme-mode', 'dark'); localStorage.setItem('onboarding_complete', 'true'); localStorage.setItem('@hm26/admin_ops_key', 'sample-not-a-key'); } catch { /* none */ } });
    await ctx.route(u => u.hostname !== 'localhost', async r => {
      const u = r.request().url(), json = (v: unknown) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }, body: JSON.stringify(v) });
      if (r.request().method() === 'OPTIONS') return json({});
      if (u.includes('/functions/v1/reel-run')) return json({ configured: true, run: run(running), modes: ['full', 'minimum'] });
      if (u.includes('/functions/v1/site-publish')) return json({ configured: true, run: run(running) });
      if (u.includes('/functions/v1/subscriber-admin') && (r.request().postData() ?? '').includes('ping')) return json({ ok: true });
      if (u.includes('/functions/v1/')) return r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, body: '{"error":"sample"}' });   // the other cards stay off
      if (u.includes('/marketing_reels') && !u.includes('posted_at=gte')) return json([reel(1, 'verify', true), reel(2, 'allday_pro', false), reel(3, 'midday_pro', false)]);
      if (u.includes('/rest/v1/')) return json([]);
      return r.abort();
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/admin?view=reels', { waitUntil: 'load', timeout: 180_000 });
    await page.waitForTimeout(12_000);
    const name = running ? 'run_going' : 'idle';
    await page.screenshot({ path: join(out, `reels_${name}_top.png`) });
    const words = () => page.evaluate(() => document.body.innerText);
    const a = await words(); await page.waitForTimeout(8_000); const z = await words();
    console.log(`${name}: text ${a === z ? 'does not change' : 'CHANGES'} over 8 s`);
    const line = page.getByText('Last run', { exact: true }).first();
    if (await line.count()) { await line.scrollIntoViewIfNeeded(); await page.screenshot({ path: join(out, `reels_${name}_run.png`) }); }
    else console.log(a.slice(0, 600));
    await ctx.close();
  }
  await b.close();
})();
