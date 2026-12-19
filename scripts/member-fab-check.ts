/**
 * Ledger 12/16 5:52 PM: the floating Check button must never sit over text. Sample rows only; nothing leaves this machine.
 *   bash scripts/build-member-web.sh <built-dir>
 *   npx tsx scripts/member-fab-check.ts <built-dir>
 * At 390 and 430 wide, Free and Pro, on Home and Slates (where the button floats): at the top of the screen and scrolled to its end,
 * no line of text may meet the button. Exit 1 on any overlap, with what was under it.
 * Also prints where the first of today's six signal cards starts, in screens (Ledger: within the second screen at 390).
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium, type Page } from 'playwright';
import { sampleAnswer, today } from './member-sample';

const dir = process.argv[2];
if (!dir) { console.error('usage: member-fab-check.ts <built-dir>'); process.exit(1); }
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json', '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let f = path.join(dir, p);
  if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});

/** Every text line on screen that meets the button's box. */
const under = (page: Page) => page.evaluate(() => {
  const fab = [...document.querySelectorAll('[role="button"],button,div')].find(el => (el.textContent ?? '').trim().endsWith('Check') && getComputedStyle(el).position === 'absolute' && el.getBoundingClientRect().width < 200);
  if (!fab) return { fab: false, hits: [] as string[] };
  const b = fab.getBoundingClientRect(), hits: string[] = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.textContent?.trim() || fab.contains(n)) continue;
    const el = n.parentElement!; const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.opacity === '0') continue;
    const r = document.createRange(); r.selectNodeContents(n);
    for (const q of r.getClientRects()) if (q.width > 0 && q.height > 0 && q.left < b.right && q.right > b.left && q.top < b.bottom && q.bottom > b.top) { hits.push(n.textContent.trim().slice(0, 50)); break; }
  }
  return { fab: true, hits };
});
const scrollEnd = (page: Page) => page.evaluate(() => {
  for (const el of document.querySelectorAll('div')) if (el.scrollHeight > el.clientHeight + 40 && getComputedStyle(el).overflowY !== 'visible') el.scrollTop = el.scrollHeight;
  window.scrollTo(0, document.body.scrollHeight);
});

(async () => {
  await new Promise<void>(r => server.listen(0, r));
  const base = `http://localhost:${(server.address() as { port: number }).port}`;
  const browser = await chromium.launch();
  let bad = 0;
  for (const w of [390, 430]) for (const tier of ['free', 'pro']) for (const addr of ['/home', '/slates']) {
    const pro = tier === 'pro', h = w === 390 ? 844 : 932;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    await ctx.clock.setFixedTime(new Date(today + 'T16:00:00Z'));
    await ctx.addInitScript(() => { localStorage.setItem('hm:theme-mode', 'dark'); localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'sample', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'sample@example.com' })); });
    await ctx.route(u => u.hostname.endsWith('supabase.co'), async route => {
      const fn = new URL(route.request().url()).pathname.split('/').pop();
      const body = (() => { try { return JSON.parse(route.request().postData() ?? '{}'); } catch { return {}; } })();
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sampleAnswer(fn, body, pro)) });
    });
    await ctx.route(u => u.hostname !== 'localhost' && !u.hostname.endsWith('supabase.co'), route => route.abort());
    const page = await ctx.newPage();
    await page.goto(base + addr, { waitUntil: 'load' }); await page.waitForTimeout(3500);
    if (addr === '/slates') { await page.getByText('List', { exact: true }).first().click().catch(() => undefined); await page.waitForTimeout(1200); }   // the button floats in the list view
    const top = await under(page);
    // the way to Check stays on the screen, in its header
    if (!(await page.getByLabel('Check a number', { exact: true }).count()) && !(await page.getByText('Check a number', { exact: true }).count())) { bad++; console.log(`✗ ${w} ${tier} ${addr}: no Check button in the header`); }
    if (addr === '/home') {
      const y = await page.evaluate(() => { const el = [...document.querySelectorAll('div')].find(d => /^Posted( 1st)?$/.test((d.textContent ?? '').trim().replace(/^⚡\s*/, ''))); return el ? el.getBoundingClientRect().top : -1; });
      console.log(`${w} ${tier} home: first of the six starts at ${Math.round(y)} px of a ${h} px screen (${y < h ? 'first' : y < 2 * h ? 'second' : 'third or later'} screen)`);
      if (w === 390 && !(y >= 0 && y < 2 * h)) { bad++; console.log('  ✗ Ledger: the first of the six must start within the second screen at 390'); }
    }
    await scrollEnd(page); await page.waitForTimeout(800);
    const end = await under(page);
    for (const [where, r] of [['top', top], ['end', end]] as const) {
      if (!r.fab) { console.log(`✓ ${w} ${tier} ${addr} ${where}: no floating button`); continue; }
      if (r.hits.length) { bad++; console.log(`✗ ${w} ${tier} ${addr} ${where}: under the button: ${r.hits.join(' | ')}`); } else console.log(`✓ ${w} ${tier} ${addr} ${where}`);
    }
    await ctx.close();
  }
  await browser.close(); server.close();
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
