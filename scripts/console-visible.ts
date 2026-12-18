/**
 * CONSOLE-3 check (Ledger 12/18 1:40 and 1:45 AM): the five areas must be on the VISIBLE screen, not only somewhere on the page.
 *   npx tsx console/build.ts --sample && npx tsx scripts/console-visible.ts <out-dir>        WK=1 runs Safari's engine
 * At 360, 390, 430 (phone, with the browser's toolbars showing and hidden), 768, 820 and 1024 (tablet, portrait and landscape):
 * a picture of the visible screen only, and for each of the five area buttons: it is inside the window, nothing covers it, and a tap
 * on it changes the area. Checked at the top of the page and again after scrolling to the end.
 */
import { chromium, webkit } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const out = process.argv[2]; if (!out) { console.error('usage: console-visible.ts <out-dir>'); process.exit(1); }
const dist = join(__dirname, '..', 'console', 'dist');
const types: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const SIZES: [string, number, number][] = [
  ['360_toolbars', 360, 560], ['360', 360, 740], ['390_toolbars', 390, 664], ['390', 390, 844], ['430_toolbars', 430, 740], ['430', 430, 932],
  ['768_portrait', 768, 1024], ['768_landscape', 1024, 768], ['820_portrait', 820, 1180], ['820_landscape', 1180, 820], ['1024_portrait', 1024, 1366], ['1024_landscape', 1366, 1024],
];
const SEEN = `(() => [...document.querySelectorAll('nav.areas button')].map(b => { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const top = document.elementFromPoint(x, y); return { name: b.textContent.replace(/\\d+$/, ''), inside: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5, onTop: !!top && b.contains(top), h: Math.round(r.height) }; }))()`;
(async () => {
  mkdirSync(out, { recursive: true });
  const wk = !!process.env.WK, b = await (wk ? webkit : chromium).launch(); const rows: Record<string, unknown>[] = []; let bad = 0;
  for (const [name, w, hgt] of SIZES) {
    const ctx = await b.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: w < 600 ? 2 : 1, hasTouch: true, ...(wk ? {} : { isMobile: true }) });
    await ctx.clock.setFixedTime(new Date('2026-12-15T15:00:00Z'));
    const page = await ctx.newPage();
    await page.route('**/*', r => { const u = new URL(r.request().url()); if (u.host !== 'console.test') return r.abort(); const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
      try { return r.fulfill({ body: readFileSync(join(dist, f)), contentType: types[f.split('.').pop()!] ?? 'text/plain' }); } catch { return r.fulfill({ status: 404, body: '' }); } });
    await page.goto('http://console.test/'); await page.getByText('Last 14 days, by day of sign-up').waitFor();
    type Seen = { name: string; inside: boolean; onTop: boolean; h: number }[];
    const atTop = await page.evaluate(SEEN) as Seen;
    await page.screenshot({ path: join(out, `visible_${name}${wk ? '__webkit' : ''}.png`) });   // the window only, never the full page
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(200);
    const atEnd = await page.evaluate(SEEN) as Seen;
    // a tap on each place, from the end of the page, changes the area
    const taps: string[] = [];
    for (const place of ['Members', 'Results', 'Growth', 'Settings', 'Today']) { await page.locator('nav.areas button', { hasText: place }).tap(); await page.waitForTimeout(250); taps.push((await page.locator('h1').textContent()) ?? ''); }
    const ok = atTop.length === 5 && [...atTop, ...atEnd].every(x => x.inside && x.onTop && x.h >= 44) && taps.join() === 'Members,Results,Growth,Settings,Today';
    if (!ok) bad++;
    rows.push({ name, w, h: hgt, ok, atTop, atEnd, taps });
    console.log(`${ok ? '✓' : '✗'} ${name} ${w}x${hgt}: ${atTop.filter(x => x.inside && x.onTop).length}/5 visible at the top, ${atEnd.filter(x => x.inside && x.onTop).length}/5 after scrolling to the end, taps ${taps.join(' ')}`);
    await ctx.close();
  }
  await b.close(); writeFileSync(join(out, `visible${wk ? '_webkit' : ''}.json`), JSON.stringify(rows, null, 1));
  console.log(bad ? `${bad} of ${SIZES.length} with a finding` : `ALL ${SIZES.length} PASS`); process.exit(bad ? 1 : 0);
})();
