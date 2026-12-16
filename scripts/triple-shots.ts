/**
 * Pictures of the Triple Board Signal on SAMPLE rows (no sign-in, no server).
 *   SAMPLE_TRIPLE=1 npx tsx scripts/triple-shots.ts <built-dir> <out-dir>     (0 = a day with none, 2 = two in one day)
 *   NO_FN=1 = the server functions are not there yet.
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium, type Page } from 'playwright';
import { sampleAnswer, today } from './member-sample';

const [dir, out] = process.argv.slice(2), N = Number(process.env.SAMPLE_TRIPLE ?? 0), NO_FN = !!process.env.NO_FN;
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]); let f = path.join(dir, p);
  if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
const tap = (label: RegExp) => async (p: Page) => { await p.getByRole('button', { name: label }).first().click({ timeout: 6000 }); await p.waitForTimeout(1200); };
const SHOTS: { name: string; addr: string; tiers: ('free' | 'pro')[]; act?: (p: Page) => Promise<void> }[] = [
  { name: 'home', addr: '/home', tiers: ['free', 'pro'] }, { name: 'slates', addr: '/slates', tiers: ['free', 'pro'] },
  ...(N && !NO_FN ? [{ name: 'sheet', addr: '/home', tiers: ['free'] as ('free')[], act: tap(/^See which one/) }, { name: 'sheet_from_slates', addr: '/slates', tiers: ['free'] as ('free')[], act: tap(/TRIPLE BOARD SIGNAL/) }] : []),
  ...(N ? [{ name: 'slates_list', addr: '/slates', tiers: ['pro'] as ('pro')[], act: async (p: Page) => { await p.getByText('List', { exact: true }).first().click(); await p.waitForTimeout(900); } }, { name: 'number', addr: `/number?date=${today}&board=allday&n=2`, tiers: ['pro'] as ('pro')[] }] : []),
];
void (async () => {
  await new Promise<void>(r => server.listen(0, r)); fs.mkdirSync(out, { recursive: true });
  const base = `http://localhost:${(server.address() as { port: number }).port}`, browser = await chromium.launch(); let bad = 0;
  for (const scheme of ['dark', 'light'] as const) for (const w of [390, 1024]) for (const s of SHOTS) for (const tier of s.tiers) {
    if (scheme === 'light' && (w !== 390 || !/^(home|sheet)$/.test(s.name))) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: w === 390 ? 844 : 900 }, deviceScaleFactor: w < 600 ? 2 : 1, isMobile: w < 600, hasTouch: w < 600, colorScheme: scheme, reducedMotion: 'reduce' });
    await ctx.clock.install({ time: new Date(today + 'T15:00:00Z') });
    await ctx.addInitScript(t => { try { localStorage.setItem('hm:theme-mode', t); localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'sample', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-0000-0000-000000000000', email: 'sample@example.com' })); } catch { /* none */ } }, scheme);
    let served = '';
    await ctx.route(u => u.hostname.endsWith('supabase.co'), r => {
      const body = (() => { try { return JSON.parse(r.request().postData() ?? '{}'); } catch { return {}; } })(), fn = new URL(r.request().url()).pathname.split('/').pop();
      if (NO_FN && /triple/.test(fn ?? '')) return r.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
      const a = JSON.stringify(sampleAnswer(fn, body, tier === 'pro')); if (fn === 'member_triple') served = a;
      return r.fulfill({ status: 200, contentType: 'application/json', body: a });
    });
    await ctx.route(u => u.hostname !== 'localhost' && !u.hostname.endsWith('supabase.co'), r => r.abort());
    const p = await ctx.newPage(), errs: string[] = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.goto(base + s.addr, { waitUntil: 'load' }); await p.waitForTimeout(2800);
    if (s.act) await s.act(p).catch(e => errs.push('tap: ' + String(e).slice(0, 160)));
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 0) errs.push(`sideways ${over}`);
    const shown = (await p.evaluate(() => document.body.innerText)).includes('TRIPLE BOARD SIGNAL'), want = N > 0 && !(NO_FN && tier === 'free');
    if (shown !== want) errs.push(`signal shown=${shown}, wanted ${want}`);
    if (tier === 'free' && /digits|places|rows/.test(served)) errs.push('a number was served to Free');
    const name = `${s.name}__${tier}__${w}${scheme === 'light' ? '__light' : ''}__n${N}${NO_FN ? '_nofn' : ''}.png`;
    await p.screenshot({ path: path.join(out, name) });
    if (errs.length) bad++;
    console.log(`${errs.length ? '✗' : '✓'} ${name} ${errs.join(' | ')}`);
    await ctx.close();
  }
  await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})();
