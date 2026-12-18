/**
 * CTA-2 pictures at 390, and the check behind item 5 in the web app: at most ONE filled button on a screen. SAMPLE rows only: no sign-in, no server.
 *
 *   EXPO_PUBLIC_SUPABASE_URL=https://sample.supabase.co EXPO_PUBLIC_SUPABASE_ANON_KEY=sample bash scripts/build-member-web.sh <built-dir>
 *   npx tsx scripts/cta2-shots.ts <built-dir> docs/cta2            pictures, then the count
 *   npx tsx scripts/cta2-shots.ts <built-dir> --count              the count only; exit 1 when a screen has two
 *
 * Filled = a button or link at least 40 px high and 90 px wide whose own background is a solid, saturated colour. Chips, tabs, tiles and
 * the round header buttons are smaller or outlined. A sheet on top of a screen is counted by itself.
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium, webkit, type Page } from 'playwright';
import { sampleAnswer, today } from './member-sample';

const [dir, out] = process.argv.slice(2);
if (!dir || !out) { console.error('usage: cta2-shots.ts <built-dir> <out-dir | --count>'); process.exit(1); }
const pictures = out !== '--count';
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let f = path.join(dir, p);
  if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
const tap = (t: string | RegExp, nth = 0) => async (p: Page) => { const x = p.getByText(t, { exact: typeof t === 'string' }).nth(nth); await x.scrollIntoViewIfNeeded(); await x.click(); await p.waitForTimeout(1200); };
const add = async (p: Page, n: string, what: string) => { await p.getByLabel('Add a number', { exact: true }).click(); await p.getByPlaceholder('3 digits').fill(n); await p.getByLabel(what, { exact: true }).click(); await p.waitForTimeout(1200); };
type Shot = { name: string; path: string; pro?: boolean; act?: (p: Page) => Promise<void>; full?: boolean; empty?: boolean };
const SHOTS: Shot[] = [
  { name: '01_my_plays_free', path: '/my-plays', full: true },
  { name: '02_my_plays_pro', path: '/my-plays', pro: true, full: true },
  { name: '03_my_plays_free_empty', path: '/my-plays', empty: true, full: true },
  { name: '04_reach_log_8th_day', path: '/my-plays', act: async p => { await tap('All plays')(p); await tap('1 older play is kept')(p); } },
  { name: '05_track_sheet', path: '/numbers', act: p => add(p, '904', 'Track it') },
  { name: '06_reach_track_4th', path: '/my-plays', act: async p => { await add(p, '904', 'Track it'); await tap('Track')(p); await p.waitForTimeout(600); } },
  { name: '07_search_free', path: '/draws?n=580', full: true },
  { name: '08_reach_search_state', path: '/draws?n=580', act: tap('Search every state') },
  { name: '09_search_pro', path: '/draws?n=580', pro: true },
  { name: '16_counts_pro', path: '/patterns?tab=counts', pro: true, full: true },
  { name: '17_counts_free_covered', path: '/patterns?tab=counts' },
  { name: '10_home_free', path: '/home', full: true },
  { name: '11_pro_sheet_from_pill', path: '/home', act: tap('Free · See Pro') },
  { name: '12_i_played_this_free', path: `/number?date=${today}&board=allday&n=2`, act: async p => { await p.getByText('Action', { exact: false }).first().click(); await tap('I played this')(p); } },
  { name: '13_invite_card', path: '/my-account', act: async p => { await p.getByTestId('invite-card').scrollIntoViewIfNeeded(); } },
  { name: '14_past_boards_share', path: '/replay', act: async p => { await p.getByText('Share this board').first().scrollIntoViewIfNeeded(); } },
  { name: '15_share_tapped', path: '/replay', act: async p => { const b = p.getByText('Share this board').nth(1); await b.scrollIntoViewIfNeeded(); const [d] = await Promise.all([p.waitForEvent('download'), b.click()]); await d.saveAs(path.join(out, '15b_board_picture.png')); } },
];
const ROUTES = ['/home', '/slates', '/numbers', '/results', '/results/states', '/results/florida', '/track-record', '/my-account', '/my-plays', '/check?n=580', '/draws?n=580', '/patterns', '/budget', '/how-to-play', '/learn', '/replay', `/number?date=${today}&board=allday&n=2`];

/** The filled buttons of what is on screen: inside the open sheet when there is one. Runs in the page. */
const COUNT = `(() => {
  const dialogs = [...document.querySelectorAll('[aria-modal="true"]')].filter(d => d.getBoundingClientRect().height > 0);
  const root = dialogs.length ? dialogs[dialogs.length - 1] : document.body, out = [];
  for (const e of root.querySelectorAll('[role=button],[role=link],a,button')) {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e), m = /rgba?\\(([^)]+)\\)/.exec(s.backgroundColor);
    if (!m || r.height < 40 || r.width < 90 || s.visibility === 'hidden' || e.closest('[aria-hidden=true]')) continue;
    const c = m[1].split(',').map(Number), a = c[3] === undefined ? 1 : c[3], hi = Math.max(c[0], c[1], c[2]), lo = Math.min(c[0], c[1], c[2]);
    if (a > 0.85 && hi > 130 && hi - lo > 60) out.push((e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 50));
  }
  return out;
})()`;

(async () => {
  await new Promise<void>(r => server.listen(0, r));
  const base = `http://localhost:${(server.address() as { port: number }).port}`;
  if (pictures) fs.mkdirSync(out, { recursive: true });
  const browser = await (process.env.WK ? webkit : chromium).launch();
  const open = async (s: { path: string; pro?: boolean; empty?: boolean; act?: (p: Page) => Promise<void> }) => {
    process.env.SAMPLE_PLAYS = s.empty ? '0' : '1';
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    await ctx.clock.setFixedTime(new Date(today + 'T15:00:00Z'));
    await ctx.addInitScript(() => {
      localStorage.setItem('hm:theme-mode', 'dark');
      localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'sample', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'sample.member@example.com' }));
    });
    await ctx.route(u => u.hostname.endsWith('supabase.co'), route => {
      const u = new URL(route.request().url()), fn = u.pathname.split('/').pop();
      const json = (x: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) });
      if (u.pathname === '/auth/v1/user') return json({ id: '00000000-0000-4000-8000-000000000001', created_at: '2026-11-04T15:00:00Z' });
      if (u.pathname.startsWith('/storage/')) return json({ error: 'not_found' }, 400);
      let body = {}; try { body = JSON.parse(route.request().postData() ?? '{}'); } catch { /* no body */ }
      return json(sampleAnswer(fn, body, !!s.pro));
    });
    await ctx.route(u => u.hostname !== 'localhost' && !u.hostname.endsWith('supabase.co'), r => r.abort());
    const page = await ctx.newPage(), errs: string[] = [];
    page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await page.goto(base + s.path, { waitUntil: 'load' }); await page.waitForTimeout(2500);
    if (s.act) await s.act(page).catch(e => errs.push('act: ' + String(e).slice(0, 200)));
    return { ctx, page, errs };
  };
  let bad = 0;
  if (pictures) for (const s of SHOTS) {
    const { ctx, page, errs } = await open(s);
    const filled = await page.evaluate(COUNT) as string[];
    if (s.full) { const h = await page.evaluate(() => Math.max(...[...document.querySelectorAll('*')].map(e => e.scrollHeight))); await page.setViewportSize({ width: 390, height: Math.min(Math.max(844, h), 5200) }); await page.waitForTimeout(500); }
    await page.screenshot({ path: path.join(out, `${s.name}.png`) });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    if (filled.length > 1 || errs.length || wide > 390) bad++;
    console.log(`${filled.length > 1 || errs.length || wide > 390 ? '✗' : '✓'} ${s.name}  filled ${JSON.stringify(filled)} width ${wide}${errs.length ? ' ' + errs.join(' | ') : ''}`);
    await ctx.close();
  }
  // Check a number is counted after its answer, which adds buttons.
  const checked = async (p: Page) => { await p.getByText('Check', { exact: true }).last().click(); await p.waitForTimeout(1200); };
  for (const pro of [false, true]) for (const r of ROUTES) {
    const { ctx, page, errs } = await open({ path: r, pro, ...(r.startsWith('/check') ? { act: checked } : {}) });
    const filled = await page.evaluate(COUNT) as string[];
    if (filled.length > 1 || errs.length) bad++;
    console.log(`${filled.length > 1 || errs.length ? '✗' : '✓'} ${pro ? 'Pro ' : 'Free'} ${r}  ${JSON.stringify(filled)}${errs.length ? ' ' + errs.join(' | ') : ''}`);
    await ctx.close();
  }
  await browser.close(); server.close();
  console.log(bad ? `✗ ${bad} screen(s) to look at` : '✓ at most one filled button on every screen');
  process.exit(bad ? 1 : 0);
})();
