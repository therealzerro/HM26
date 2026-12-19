/**
 * COUNTS-FB-1 — pictures of Growth, Counts on the SAMPLE build, and each number tapped: the list in Members must hold exactly that many.
 *   npx tsx console/build.ts --sample && npx tsx scripts/counts-fb-shots.ts <out-dir>        WK=1 runs Safari's engine
 */
import { chromium, webkit } from 'playwright';
import { mkdirSync, readFileSync } from 'fs';
import { join } from 'path';
const out = process.argv[2]; if (!out) { console.error('usage: counts-fb-shots.ts <out-dir>'); process.exit(1); }
const dist = join(__dirname, '..', 'console', 'dist');
const types: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
(async () => {
  mkdirSync(out, { recursive: true }); let bad = 0;
  const b = await (process.env.WK ? webkit : chromium).launch();
  for (const [w, hgt] of [[390, 844], [820, 1180]] as const) {
    const ctx = await b.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: 2, hasTouch: true });
    await ctx.clock.setFixedTime(new Date('2026-12-18T17:00:00Z'));
    const page = await ctx.newPage(); page.on('pageerror', e => { bad++; console.log('error', e.message); });
    await page.route('**/*', r => { const u = new URL(r.request().url()), f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1); if (u.host !== 'console.test') return r.abort();
      try { return r.fulfill({ body: readFileSync(join(dist, f)), contentType: types[f.split('.').pop()!] ?? 'text/plain' }); } catch { return r.fulfill({ status: 404, body: '' }); } });
    await page.goto('http://console.test/'); await page.getByText('Last 14 days, by day of sign-up').waitFor();
    const open = async () => { await page.locator('nav.areas button', { hasText: 'Growth' }).tap(); await page.getByRole('heading', { name: 'Facebook Pro', exact: true }).waitFor(); };
    await open();
    const size = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('.who-now button')].filter(x => x.getBoundingClientRect().height < 44).length }));
    const cards = page.locator('.who-now'), n = await page.locator('.who-now button').count();
    const a = (await cards.first().boundingBox())!, z = (await cards.last().boundingBox())!, y = Math.max(0, a.y + await page.evaluate(() => scrollY) - 12);
    if (!process.env.WK) await page.screenshot({ path: join(out, `counts_${w}.png`), fullPage: true, clip: { x: 0, y, width: w, height: z.y + z.height - a.y + 24 } });
    for (let i = 0; i < n; i++) {
      const t = page.locator('.who-now button').nth(i), said = (await t.textContent())!, num = Number((await t.locator('b').textContent())!.replace(/,/g, ''));
      await t.tap(); await page.locator('#who-list').waitFor(); await page.waitForTimeout(120);
      const found = Number((await page.getByText(/^\d+ found$/).textContent())!.split(' ')[0]), pressed = await page.locator('.who-now button[aria-pressed=true] b').allTextContents();
      const ok = found === num && pressed.every(x => Number(x.replace(/,/g, '')) === num); if (!ok) bad++;
      console.log(`${ok ? 'ok    ' : 'BROKEN'} ${w} "${said}" opens ${found}, Members shows ${pressed.join() || 'it in the list only'}`);
      await open();
    }
    if (size.over > 0 || size.small) bad++;
    console.log(`${w}: sideways ${size.over}, under 44 px ${size.small}`); await ctx.close();
  }
  await b.close(); console.log(bad ? `${bad} BROKEN` : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
