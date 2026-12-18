/**
 * HOME-GRADED-1 pictures and checks: Home's graded card at 360, 390 and 430, Free and Pro, light and dark. SAMPLE rows only.
 *   EXPO_PUBLIC_SUPABASE_URL=https://sample.supabase.co EXPO_PUBLIC_SUPABASE_ANON_KEY=sample bash scripts/build-member-web.sh <built-dir>
 *   npx tsx scripts/home-graded-shots.ts <built-dir> docs/home_graded
 * Fails when a digit is cut or covered, the card is wider than the screen, two filled buttons stand on Home, or the buttons do not open Slates.
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium, type Page } from 'playwright';
import { day, sampleAnswer, today } from './member-sample';

const [dir, out] = process.argv.slice(2);
if (!dir || !out) { console.error('usage: home-graded-shots.ts <built-dir> <out-dir>'); process.exit(1); }
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]); let f = path.join(dir, p);
  if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
type Case = 'exact' | 'box' | 'none' | 'late';
type Row = { slate_date: string; scope: string; rank: number; posted_order: string };
/** Yesterday's All-Day matches of each case, on the made-up board's own numbers. DC = the longest state name. */
const PLACES: Record<Case, [number, string, 'midday' | 'evening', boolean][]> = {
  exact: [[2, 'GA', 'evening', true], [1, 'TX', 'midday', false], [4, 'DC', 'evening', false], [4, 'FL', 'midday', false], [4, 'OH', 'evening', false]],
  box: [[1, 'GA', 'evening', false], [5, 'DC', 'midday', false]], none: [], late: [[3, 'GA', 'evening', false]],
};
const answer = (fn: string | undefined, body: Record<string, unknown>, pro: boolean, kind: Case, offer: boolean): unknown => {
  if (fn === 'pro_week_window') return { open: offer };
  const a = sampleAnswer(fn, body, pro);
  if (fn === 'member_board_times' && kind === 'late') return [...(a as unknown[]), { slate_date: day(-1), scope: 'allday', board_set_at: `${day(-1)}T18:00:00Z`, after_draw: true, late_draws: [], no_marks: false }];
  if (fn === 'member_matches') {
    const rows = (a as (Row & { session: string })[]).filter(m => !(m.slate_date === day(-1) && m.scope === 'allday'));
    if (String(body.p_to ?? today) < day(-1)) return rows;
    const b = sampleAnswer('member_boards', { p_from: day(-1), p_to: day(-1) }, true) as Row[];
    return [...rows, ...PLACES[kind].map(([rank, jurisdiction, session, exact]) => { const n = b.find(x => x.scope === 'allday' && x.rank === rank && x.slate_date === day(-1))!.posted_order; return { slate_date: day(-1), scope: 'allday', rank, posted_order: n, jurisdiction, session, result_digits: exact ? n : n[2] + n[0] + n[1], match_type: exact ? 'straight' : 'box' }; })];
  }
  return a;
};
/** Every digit whole: the number's own box holds its text, sits inside its tile, and nothing else of the tile lies on it. */
const CHECK = `(() => {
  const bad = [], card = document.querySelector('[data-testid=home-graded]'); if (!card) return ['no card'];
  const c = card.getBoundingClientRect(); if (c.left < 0 || c.right > innerWidth + 0.5) bad.push('card wider than the screen');
  const tiles = [...card.querySelectorAll('[data-testid=graded-tile]')]; if (tiles.length !== 6) bad.push(tiles.length + ' tiles');
  for (const t of tiles) { const d = t.querySelector('[data-testid=graded-digits]'), r = d.getBoundingClientRect(), b = t.getBoundingClientRect();
    if (d.scrollWidth > d.clientWidth + 1 || r.left < b.left || r.right > b.right || r.bottom > b.bottom) bad.push('digits cut: ' + d.textContent);
    for (const e of t.querySelectorAll('div,svg')) { if (e === d || e.contains(d) || d.contains(e) || !(e.textContent || e.tagName === 'svg')) continue; const x = e.getBoundingClientRect(); if (x.width && x.left < r.right - 1 && x.right > r.left + 1 && x.top < r.bottom - 1 && x.bottom > r.top + 1) bad.push('covered: ' + d.textContent); if (x.right > b.right + 1 || x.bottom > b.bottom + 1) bad.push('spills: ' + e.textContent); } }
  const words = card.innerText; if (/\\bof (6|six)\\b|\\bno match\\b/i.test(words)) bad.push('a banned word');
  const filled = [...document.querySelectorAll('[role=button],[role=link],a,button')].filter(e => { const r = e.getBoundingClientRect(), m = /rgba?\\(([^)]+)\\)/.exec(getComputedStyle(e).backgroundColor); if (!m || r.height < 40 || r.width < 90) return false; const k = m[1].split(',').map(Number), hi = Math.max(k[0], k[1], k[2]), lo = Math.min(k[0], k[1], k[2]); return (k[3] === undefined || k[3] > 0.85) && hi > 130 && hi - lo > 60; });
  if (filled.length > 1) bad.push('filled buttons: ' + filled.map(e => e.textContent).join(' / ')); return bad;
})()`;

(async () => {
  await new Promise<void>(r => server.listen(0, r)); fs.mkdirSync(out, { recursive: true });
  const base = `http://localhost:${(server.address() as { port: number }).port}`, browser = await chromium.launch(); let bad = 0;
  const open = async (w: number, pro: boolean, theme: string, kind: Case, offer = true) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: theme as 'dark' });
    await ctx.clock.setFixedTime(new Date(today + 'T15:00:00Z'));
    await ctx.addInitScript(t => { localStorage.setItem('hm:theme-mode', t); localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'sample', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'sample.member@example.com' })); }, theme);
    await ctx.route(u => u.hostname.endsWith('supabase.co'), route => {
      const u = new URL(route.request().url()), json = (x: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) });
      if (u.pathname === '/auth/v1/user') return json({ id: '00000000-0000-4000-8000-000000000001', created_at: '2026-11-04T15:00:00Z' });
      if (u.pathname.startsWith('/storage/')) return json({ error: 'not_found' }, 400);
      let body = {}; try { body = JSON.parse(route.request().postData() ?? '{}'); } catch { /* none */ }
      return json(answer(u.pathname.split('/').pop(), body, pro, kind, offer));
    });
    await ctx.route(u => u.hostname !== 'localhost' && !u.hostname.endsWith('supabase.co'), r => r.abort());
    const page = await ctx.newPage(); await page.goto(base + '/home', { waitUntil: 'load' }); await page.getByTestId('home-graded').waitFor({ timeout: 20000 }); await page.waitForTimeout(1200); return { ctx, page };
  };
  const say = (ok: boolean, what: string) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${what}`); };
  const snap = async (page: Page, name: string) => { await page.getByTestId('home-graded').scrollIntoViewIfNeeded(); await page.getByTestId('home-graded').screenshot({ path: path.join(out, `${name}.png`) }); };
  for (const w of [360, 390, 430]) for (const pro of [true, false]) for (const theme of ['light', 'dark']) {
    const { ctx, page } = await open(w, pro, theme, 'exact'), r = await page.evaluate(CHECK) as string[], name = `${pro ? 'pro' : 'free'}_${theme}_${w}`;
    say(!r.length, `${name} ${r.join('; ')}`); await snap(page, name); await ctx.close();
  }
  for (const kind of ['box', 'none', 'late'] as const) { const { ctx, page } = await open(390, true, 'dark', kind), r = await page.evaluate(CHECK) as string[]; say(!r.length, `${kind} ${r.join('; ')}`); await snap(page, `case_${kind}`); await ctx.close(); }
  { const { ctx, page } = await open(390, true, 'dark', 'exact'); await page.getByText("See how it's scored").click(); await page.waitForTimeout(700); say(await page.getByText('Analysis, not a prediction.').isVisible(), 'the scoring sheet opens'); await page.screenshot({ path: path.join(out, 'sheet.png') }); await ctx.close(); }
  for (const [pro, label] of [[true, "Open today's board"], [false, "See today's six, scored the same way"]] as const) { const { ctx, page } = await open(390, pro, 'dark', 'exact'); await page.getByText(label).click(); await page.waitForTimeout(1500); say(new URL(page.url()).pathname === '/slates', `${label} opens Slates`); await ctx.close(); }
  await browser.close(); server.close(); console.log(bad ? `✗ ${bad} to look at` : '✓ all'); process.exit(bad ? 1 : 0);
})();
