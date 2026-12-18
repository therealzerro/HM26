/**
 * LAUNCH-1 section 3 — the site's welcome, run in a real browser on sample rows: the email opens six for 4 hours, then the
 * device is a visitor again with the free log-in as its first door. No network: site-board and web-lead are stand-ins.
 *   npm run site:welcome [-- <picture folder>]
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { chromium, type Page } from 'playwright';
process.env.SITE_TURNSTILE_SITE_KEY = '0x4AAAAAAAAAAAAAAAAAAAAA';
import { buildSite } from '../site/build';

const shots = process.argv[2];
const NOW = new Date('2026-12-14T09:10:00-05:00');
const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '../site/fixtures/sample.json'), 'utf8')); // today's board, not graded yet
raw.days = raw.days.filter((d: any) => !(d.slate_date === '2026-12-14' && d.scope === 'allday')).concat({ slate_date: '2026-12-14', scope: 'allday', midday_rows: 30, evening_rows: 0, graded_final: false });
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wl-')), 'f.json'); fs.writeFileSync(file, JSON.stringify(raw));
const r = buildSite({ now: NOW, samples: true, fixtures: file });
const TOKEN = `m1.${Math.floor(NOW.getTime() / 1000 + 14400).toString(36)}.${'A'.repeat(43)}`;
const SIX = ['850', '911', '922', '933', '944', '955'];
let fails = 0, refuse = false; const ok = (name: string, yes: boolean) => { console.log(`${yes ? 'pass' : 'FAIL'}  ${name}`); if (!yes) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York' });
  await ctx.clock.install({ time: NOW });
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.pathname.endsWith('/site-board')) { const m = !!route.request().headers().authorization; if (m && refuse) return route.fulfill({ status: 401, json: { error: 'token' } }); return route.fulfill({ json: { date: '2026-12-14', set_at: '2026-12-14T13:23:00Z', before: true, member: m, rows: SIX.slice(0, m ? 6 : 1).map((n, i) => ({ rank: i + 1, n, e: 90 })) } }); }
    const page = r.pages.find(p => p.path === u.pathname); if (page && u.hostname === 's.test') return route.fulfill({ contentType: 'text/html', body: page.html });
    // SEO-2 step 1: the page's own script is a file of the build now, served as the site serves it.
    const own = r.files[u.pathname.slice(1)]; if (own !== undefined && u.hostname === 's.test') return route.fulfill({ contentType: u.pathname.endsWith('.js') ? 'text/javascript' : 'text/plain', body: own });
    const f = r.assets[u.pathname.slice(1)]; return f && u.hostname === 's.test' ? route.fulfill({ body: fs.readFileSync(f) }) : route.abort();
  });
  const g = await ctx.newPage(); const errs: string[] = []; g.on('pageerror', e => errs.push(e.message));
  const open = (p: Page) => p.locator('[data-card] [data-tiles] .tl:not(.cv)').count();
  const none = async () => { const h = await g.content(); return SIX.slice(1).every(n => !h.includes(n)); };
  const pic = async (n: string) => { if (shots) await g.screenshot({ path: path.join(shots, `${n}.png`) }); };
  await g.goto('http://s.test/');
  ok('first welcome: one open, five covered, no log-in door yet', await open(g) === 1 && await none() && !(await g.locator('.agn').isVisible())); await pic('1_first');
  await g.evaluate(t => (window as any).hmIn(t, ''), TOKEN); await g.waitForFunction(() => document.querySelectorAll('[data-card] [data-tiles] .tl:not(.cv)').length === 6);
  ok('email given: six open, after-email part shown', await open(g) === 6 && await g.locator('[data-after]').isVisible());
  await g.goto('http://s.test/?welcome'); await g.waitForTimeout(100);
  ok('the way back: the welcome shows one open with the log-in door, and nothing is lost', await open(g) === 1 && await none() && await g.locator('.agn').isVisible());
  await g.goto('http://s.test/'); await g.waitForFunction(() => document.querySelectorAll('[data-card] [data-tiles] .tl:not(.cv)').length === 6);
  ok('home again inside the 4 hours: six open; the wordmark leads to the welcome', await g.locator('.top a').first().getAttribute('href') === '/?welcome');
  await ctx.clock.fastForward('03:59:00'); ok('3 h 59 min: still six', await open(g) === 6);
  const again = g.waitForEvent('load'); await ctx.clock.fastForward('00:01:05'); await again;
  ok('4 hours, page left open: it reloads as a visitor; numbers 2 to 6 are nowhere in the page', await open(g) === 1 && await none());
  ok('second welcome: the free log-in comes first, the email box under it', await g.locator('.agn').isVisible() && (await g.locator('.agn').boundingBox())!.y < (await g.locator('#lead-e').boundingBox())!.y); await pic('2_second');
  await g.goto('http://s.test/florida/'); await g.locator('[data-gate]').first().click();
  ok('soft gates are closed again', await g.locator('[data-gate]').first().getAttribute('aria-expanded') !== 'true');
  await g.goto('http://s.test/'); await g.evaluate(t => (window as any).hmIn(t, ''), TOKEN); await g.waitForFunction(() => document.querySelectorAll('[data-card] [data-tiles] .tl:not(.cv)').length === 6);
  ok('the same email opens them again', await open(g) === 6);
  await g.evaluate(() => localStorage.removeItem('hm_site_at')); await g.reload();
  ok('a device from the old 365-day rule starts over', await open(g) === 1 && await g.locator('.agn').isVisible());
  // 8d: the web app's marker. https, as the cookie is Secure.
  const MARK = `m2.${Math.floor(NOW.getTime() / 1000 + 30 * 86400).toString(36)}.${'B'.repeat(43)}`;
  await g.evaluate(() => localStorage.clear());
  const card = (v: string) => ctx.addCookies([{ name: 'hm_acct', value: v, domain: '.s.test', path: '/', secure: true, sameSite: 'Lax' as const }]);
  await card(MARK); await g.goto('https://s.test/'); await g.waitForFunction(() => document.querySelectorAll('[data-card] [data-tiles] .tl:not(.cv)').length === 6);
  ok('marker: six open, no after-email part', await open(g) === 6 && !(await g.locator('[data-after]').isVisible()));
  ok('marker: the header and the first door open the web app', (await g.locator('.top .t').innerText()) === 'Open the web app' && (await g.locator('[data-hero-btn]').first().innerText()) === 'Open the web app');
  ok('marker: the header fits', await g.evaluate(() => document.documentElement.scrollWidth <= 390)); await pic('8d_marker');
  await ctx.clock.fastForward('05:00:00'); ok('marker: no 4-hour clock', await open(g) === 6);
  await g.goto('https://s.test/florida/'); await g.locator('[data-gate]').first().click();
  ok('marker: the free rows open', await g.locator('[data-gate]').first().getAttribute('aria-expanded') === 'true'); await pic('8d_state');
  await g.goto('https://s.test/?welcome'); ok('marker: the way back still shows the welcome', await open(g) === 1 && (await g.locator('.top .t').innerText()) === 'Log in');
  refuse = true; await g.goto('https://s.test/'); await g.waitForFunction(() => !document.cookie.includes('hm_acct=m2')); await g.waitForLoadState('load');
  ok('a refused marker is dropped and the visitor page shows', await open(g) === 1 && await none() && (await g.locator('.top .t').innerText()) === 'Log in'); refuse = false;
  ok('no page error', errs.length === 0); if (errs.length) console.log(errs);
  await b.close(); console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
})();
