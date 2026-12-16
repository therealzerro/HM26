/**
 * M5-R2 and LAUNCH-1 section 4 — pictures on SAMPLE rows (no sign-in, no server).
 *   bash scripts/build-member-web.sh <built-dir> && npx tsx scripts/match-shots.ts <built-dir> <out-dir>
 *   SAMPLE_HELD=1 npx tsx scripts/match-shots.ts <built-dir> <out-dir>      Slates at 12:40 AM, before the day's workflow
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium, type Page } from 'playwright';
import { day, sampleAnswer, today } from './member-sample';

const [dir, out, only] = process.argv.slice(2);
const HELD = !!process.env.SAMPLE_HELD;
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]); let f = path.join(dir, p);
  if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
type Shot = { name: string; addr: string; tiers: ('free' | 'pro')[]; w?: number; tall?: boolean; act?: (p: Page) => Promise<void> };
const tap = (t: string | RegExp, nth = 0) => async (p: Page) => { await p.getByText(t).nth(nth).click({ timeout: 6000 }); await p.waitForTimeout(1800); };
const both: ('free' | 'pro')[] = ['free', 'pro'];
const SHOTS: Shot[] = HELD ? [
  { name: 'slates_before_workflow', addr: '/slates', tiers: both }, { name: 'slates_before_workflow_evening', addr: '/slates', tiers: both, act: tap('🌙 Evening') },
  { name: 'slates_before_workflow_matches', addr: '/slates', tiers: both, act: tap('Matches') }, { name: 'slates_before_workflow_wide', addr: '/slates', tiers: both, w: 1280 },
  { name: 'slates_before_workflow_list', addr: '/slates', tiers: ['free'], act: tap('List') },
] : [
  { name: 'state_page', addr: '/results/florida', tiers: both, tall: true }, { name: 'past_results', addr: `/results/florida/past/${today.slice(0, 7)}`, tiers: both }, { name: 'calendar', addr: `/results/florida/calendar/${today.slice(0, 7)}`, tiers: both },
  { name: 'all_states', addr: '/results/all', tiers: both, tall: true }, { name: 'all_states_matches_only', addr: '/results/all', tiers: ['free'], act: async p => { await p.getByRole('checkbox', { name: /^Matches/ }).click(); await p.waitForTimeout(600); } },
  { name: 'all_states_no_match_day', addr: `/results/all?date=${day(-2)}`, tiers: both },
  { name: 'pro_board_match_open', addr: '/results/all', tiers: ['free'], act: async p => { await p.getByRole('button', { name: /STRAIGHT MATCH.*Midday board/ }).first().click(); await p.waitForTimeout(2500); } },
  { name: 'pro_board_match_open_yesterday', addr: `/results/all?date=${day(-1)}`, tiers: ['free'], act: async p => { await p.getByRole('button', { name: /STRAIGHT MATCH.*Evening board/ }).first().click(); await p.waitForTimeout(2500); } },
  { name: 'home', addr: '/home', tiers: both, tall: true }, { name: 'home_midday_covered', addr: '/home', tiers: ['free'], tall: true, act: tap('☀️ Midday') },
  { name: 'pro_sheet', addr: '/home', tiers: ['free'], tall: true, act: tap('Free · See Pro') }, { name: 'slates', addr: '/slates', tiers: both }, { name: 'record', addr: '/track-record', tiers: both }, { name: 'replay', addr: '/replay', tiers: ['free'] },
  { name: 'number', addr: `/number?date=${today}&board=allday&n=2`, tiers: ['pro'] }, { name: 'home_wide', addr: '/home', tiers: both, w: 1280 }, { name: 'numbers', addr: '/numbers', tiers: ['free'] },
];
(async () => {
  await new Promise<void>(r => server.listen(0, r)); fs.mkdirSync(out, { recursive: true });
  const base = `http://localhost:${(server.address() as { port: number }).port}`, browser = await chromium.launch(); let bad = 0;
  for (const s of SHOTS.filter(x => !only || x.name.includes(only))) for (const tier of s.tiers) {
    const w = s.w ?? 390, ctx = await browser.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: w < 600 ? 2 : 1, isMobile: w < 600, hasTouch: w < 600, colorScheme: 'dark' });
    await ctx.clock.install({ time: new Date(today + (HELD ? 'T05:40:00Z' : 'T15:00:00Z')) });
    await ctx.addInitScript(() => { try { localStorage.setItem('hm:theme-mode', 'dark'); localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'sample', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'sample@example.com' })); } catch { /* blank page */ } });
    await ctx.route(u => u.hostname.endsWith('supabase.co'), r => { const body = (() => { try { return JSON.parse(r.request().postData() ?? '{}'); } catch { return {}; } })(); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sampleAnswer(new URL(r.request().url()).pathname.split('/').pop(), body, tier === 'pro') ?? null) }); });
    await ctx.route(u => u.hostname !== 'localhost' && !u.hostname.endsWith('supabase.co'), r => r.abort());
    const p = await ctx.newPage(), errs: string[] = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.goto(base + s.addr, { waitUntil: 'load' }); await p.waitForTimeout(2500);
    if (s.act) await s.act(p).catch(e => errs.push('tap: ' + String(e).slice(0, 160)));
    const seen = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - window.innerWidth, marks: [...document.querySelectorAll('[data-match]')].map(e => `${(e as HTMLElement).dataset.match}:${getComputedStyle(e).backgroundColor}`).filter((x, i, a) => a.indexOf(x) === i).sort().join(' ') }));
    await p.screenshot({ path: path.join(out, `${s.name}__${tier}${w === 390 ? '' : '__' + w}.png`) });
    if (s.tall) { await p.setViewportSize({ width: w, height: 2600 }); await p.waitForTimeout(700); await p.screenshot({ path: path.join(out, `${s.name}__${tier}__tall.png`) }); }
    // the colour rule, as painted: gold only on a straight, green only on a box
    if (errs.length || seen.over > 0 || /straight:rgb\(52|box:rgb\(255/.test(seen.marks)) bad += 1;
    console.log(`${errs.length ? '✗' : '✓'} ${s.name} ${tier} overflow=${seen.over} painted=[${seen.marks}] ${errs.join(' | ')}`);
    await ctx.close();
  }
  await browser.close(); server.close(); if (bad) { console.error(`${bad} with a fault`); process.exit(1); }
})();
