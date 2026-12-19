/**
 * WEBAPP-UI-3 and RECORD-2 — pictures (made-up rows) and checks of the member build, the public record and the join page.
 *   npx tsx scripts/webapp-ui3-shots.ts <member build> <site build> <join build> <out>    CHECK=1: no pictures; 390 and 1280 in both engines, 360 and 820 in Chromium. ENG=webkit and W=390 pick one
 * The member build needs EXPO_PUBLIC_ANALYTICS_LIVE=1 for the event checks (every outside host is stopped here, so nothing is sent).
 * The builds are made from sample rows (scripts/member-sample.ts, scripts/record-sample.ts). Nothing is read from or written to our systems.
 */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import { chromium, webkit, type Page } from 'playwright';
import { day, sampleAnswer, today } from './member-sample';

const [, , MEMBER, SITE, JOIN, OUT] = process.argv, CHECK = !!process.env.CHECK, ONLY = (process.env.ONLY ?? '').split(',').filter(Boolean);
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.json': 'application/json' };
const serve = (dir: string, spa: boolean) => new Promise<{ base: string; stop: () => void }>(done => {
  const s = http.createServer((q, r) => {
    const p = decodeURIComponent((q.url ?? '/').split('?')[0]); let f = path.join(dir, p);
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f) && spa) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
    if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'text/plain' }); fs.createReadStream(f).pipe(r);
  }).listen(0, () => done({ base: `http://localhost:${(s.address() as { port: number }).port}`, stop: () => s.close() }));
});
let bad = 0, good = 0;
const ok = (what: string, pass: boolean, got?: unknown) => { if (pass) good++; else { bad++; console.log(`FAIL ${what}`, got ?? ''); } };
const wide = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
/** Every control a thumb may need, 44 px or more to the touch (probed 21 px out from the centre where the drawn one is smaller). */
const small = (p: Page) => p.evaluate(() => [...document.querySelectorAll('button,a,[role=button],[role=link],[role=radio],summary')].flatMap(el => {
  const r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0) || r.height >= 43.5 || r.top < 60 || r.bottom > innerHeight - 70) return [];
  if (getComputedStyle(el).display === 'inline') return [];
  return [`${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)} ${Math.round(r.height)}`];
}));

(async () => {
  const M = await serve(MEMBER, true), S = await serve(SITE, false), J = await serve(JOIN, false);
  if (!CHECK) fs.mkdirSync(OUT, { recursive: true });
  for (const engine of process.env.ENG ? [process.env.ENG === 'webkit' ? webkit : chromium] : CHECK ? [chromium, webkit] : [chromium]) {
    const b = await engine.launch(), E = engine.name();
    const open = async (url: string, o: { w?: number; h?: number; theme?: 'dark' | 'light'; pro?: boolean; states?: string; quiet?: boolean; /** Eastern time of the visit, '10:00' if not given */ et?: string; held?: boolean } = {}) => {
      const w = o.w ?? 390, c = await b.newContext({ viewport: { width: w, height: o.h ?? 844 }, deviceScaleFactor: CHECK ? 1 : 2, colorScheme: o.theme ?? 'dark', ...(E === 'chromium' && w < 600 ? { isMobile: true, hasTouch: true } : {}) });
      const seen: [string, unknown][] = [], asked: string[] = [];
      await c.exposeFunction('hmSeen', (n: string, p: unknown) => { seen.push([n, p]); });
      await c.addInitScript(([theme]) => {
        (window as unknown as { hmv: unknown }).hmv = (n: string, p: unknown) => { void (window as unknown as { hmSeen: (n: string, p: unknown) => void }).hmSeen(n, p); };
        try { localStorage.setItem('hm:theme-mode', theme); localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'sample', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'sample@example.com' })); } catch { /* no storage */ }
      }, [o.theme ?? 'dark']);
      if (url.startsWith(M.base)) {
        await c.clock.install({ time: new Date(`${today}T${o.et ?? '10:00'}:00-05:00`) });   // a clock that runs: a stopped one also stops the slide from screen to screen
        await c.route(u => u.hostname.endsWith('supabase.co'), r => {
          const fn = new URL(r.request().url()).pathname.split('/').pop(); let body = {}; try { body = JSON.parse(r.request().postData() ?? '{}'); } catch { /* none */ }
          if (fn === 'member_boards') asked.push((body as { p_from: string }).p_from);
          if (o.states !== undefined) process.env.SAMPLE_STATES = o.states; else delete process.env.SAMPLE_STATES;
          if (o.held) process.env.SAMPLE_EVENING_HELD = '1'; else delete process.env.SAMPLE_EVENING_HELD;
          let a = sampleAnswer(fn, body, o.pro ?? false);
          if (o.quiet && fn === 'member_matches') a = (a as { slate_date: string }[]).filter(x => x.slate_date !== day(-1));
          return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(a) });
        });
      }
      if (url.startsWith(J.base)) await c.clock.install({ time: new Date('2026-12-18T14:00:00Z') });   // the sample record's day, so its card is yesterday's
      await c.route(u => u.hostname !== 'localhost' && !u.hostname.endsWith('supabase.co'), r => (r.request().url().endsWith('/proof.json') ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(path.join(SITE, 'proof.json'), 'utf8') }) : r.abort()));
      const p = await c.newPage(); p.on('pageerror', e => ok(`${E} ${w} ${url.replace(/^http:\/\/localhost:\d+/, '')} no script error`, false, String(e).slice(0, 160)));
      await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(url.startsWith(M.base) ? 1600 : 250);
      return Object.assign(p, { seen, asked });
    };
    const shot = async (p: Page, name: string) => { if (!CHECK && (!ONLY.length || ONLY.some((x: string) => name.includes(x)))) await p.screenshot({ path: path.join(OUT, `${name}.png`) }); };
    const close = (p: Page) => p.context().close();
    const id = (p: Page, t: string) => p.getByTestId(t).filter({ visible: true });

    if (!CHECK) {
      for (const pro of process.env.PUBLIC_ONLY ? [] : [true, false]) for (const theme of ['dark', 'light'] as const) {
        const t = `${pro ? 'pro' : 'free'}_${theme}`, o = { pro, theme };
        let p: Page;
        for (const [n, addr, h] of [['home', '/home', 2400], ['my-numbers', '/numbers', 1100], ['results', '/results/all', 900], ['profile', '/my-account', 1300]] as const) { p = await open(M.base + addr, { ...o, h }); await shot(p, `${n}__${t}`); if (n === 'profile') { await id(p, 'profile-row').click(); await p.waitForTimeout(300); await shot(p, `${n}-open__${t}`); } await close(p); }
        p = await open(M.base + '/home', o); await id(p, 'yesterday-results').scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await shot(p, `home-button__${t}`); await id(p, 'yesterday-results').click(); await p.waitForTimeout(700); await shot(p, `home-yesterday-sheet__${t}`); await close(p);
        if (!pro) { p = await open(M.base + '/home', { ...o, et: '07:50', held: true }); await id(p, 'yesterday-results').scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await shot(p, `home-button-before-830__${t}`); await id(p, 'yesterday-results').click(); await p.waitForTimeout(700); await shot(p, `home-yesterday-sheet-before-830__${t}`); await close(p); }
        p = await open(M.base + '/home', { ...o, quiet: true }); await id(p, 'yesterday-results').scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await shot(p, `home-button-no-match__${t}`); await close(p);
        p = await open(M.base + '/track-record?from=row&mode=all&period=30', o); await shot(p, `record-all__${t}`);
        await p.mouse.move(195, 500); await p.mouse.wheel(0, 900); await p.waitForTimeout(400); await shot(p, `record-all-collapsed__${t}`); await close(p);
        p = await open(M.base + '/track-record?from=row&mode=state&period=30', { ...o, h: 1000, states: 'FL' }); await id(p, 'record-row').first().click(); await p.waitForTimeout(300); await shot(p, `record-state__${t}`); await close(p);
        p = await open(M.base + '/track-record?from=row&mode=state&period=30', o); await shot(p, `record-state-several__${t}`); await id(p, 'stamp-state').click(); await p.waitForTimeout(300); await shot(p, `zk30-app__${t}`); await close(p);
        p = await open(M.base + `/track-record?from=tile&mode=all&period=30&board=allday&day=${day(-1)}&n=000`, o); await close(p);
      }
      for (const [n, u, h] of [['site-record-michigan-1', S.base + '/record/michigan/', 1500], ['site-record-michigan-2', S.base + '/record/michigan/2/', 1500], ['site-home-360', S.base + '/', 740], ['join', J.base + '/', 1500], ['site-home-best', S.base + '/', 1300]] as const) {
        const p = await open(u, { h, w: n.endsWith('360') ? 360 : 390 }); if (n.startsWith('site-record')) await p.locator('.rr summary').first().click(); await p.waitForTimeout(200); await shot(p, n); await close(p);
      }
      for (const [n, u] of [['zk30-site', S.base + '/record/michigan/'], ['zk30-join', J.base + '/']] as const) { const p = await open(u); await p.locator('[data-zk]').click(); await p.waitForTimeout(400); await shot(p, n); await close(p); }
    } else {
      for (const w of (process.env.W ? process.env.W.split(',').map(Number) : E === 'chromium' ? [360, 390, 820, 1280] : [390, 1280])) {
        const h = w < 600 ? 800 : 900, at = `${E} ${w}`;
        for (const [n, addr] of [['home', '/home'], ['numbers', '/numbers'], ['results', '/results/all'], ['results tab', '/results'], ['profile', '/my-account'], ['record', '/track-record'], ['record state', '/track-record?mode=state']]) for (const pro of [true, false]) {
          const p = await open(M.base + addr, { w, h, pro }); ok(`${at} ${n} ${pro ? 'pro' : 'free'}: no sideways scroll`, await wide(p) <= 0, await wide(p));
          if (n !== 'results tab' && w < 1024) { const s = await small(p); ok(`${at} ${n}: 44 px to the touch`, !s.length, s.slice(0, 6)); } await close(p);
        }
        // Home: the paths, each by its own tap
        const land = async (name: string, tap: (p: Page) => Promise<void>, want: RegExp, ev: object, o: { pro?: boolean; states?: string } = { pro: true }) => {
          const p = await open(M.base + '/home', { w, h, ...o }); await tap(p); await p.waitForTimeout(900); const u = new URL(p.url()), got = u.pathname + u.search;
          ok(`${at} path ${name}`, want.test(got), got); const e = p.seen.find(x => x[0] === 'record_open'); ok(`${at} path ${name}: event`, JSON.stringify(e?.[1]) === JSON.stringify(ev), p.seen); return p;
        };
        const sheet = async (p: Page) => { await id(p, 'yesterday-results').click(); await p.waitForTimeout(600); };
        await close(await land('hero', p => id(p, 'score-hero').click(), /mode=all&period=30&board=allday$/, { from: 'hero', mode: 'all' }));
        await close(await land('yesterday', async p => { await sheet(p); ok(`${at} yesterday_open`, p.url().includes('/home')); await id(p, 'full-record').click(); }, new RegExp(`board=evening&day=${day(-1)}$`), { from: 'yesterday', mode: 'all' }));
        const t = await land('tile', async p => { await sheet(p); await p.locator('[data-testid=graded-tile][data-match]').first().click(); }, new RegExp(`day=${day(-1)}&n=\\d{3}$`), { from: 'tile', mode: 'all' });
        ok(`${at} tile: that match is marked`, await id(t, 'asked-match').count() >= 1); ok(`${at} tile: its day is on screen`, await t.getByTestId(/^asked-/).filter({ visible: true }).first().evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; })); await close(t);
        await close(await land('marquee', p => p.getByTestId('ticker-open').click(), /mode=all&period=7&board=all$/, { from: 'marquee', mode: 'all' }));
        await close(await land('row, states saved', p => id(p, 'record-row-link').click(), /mode=state&period=30&board=all$/, { from: 'row', mode: 'state' }));
        await close(await land('row, none saved', p => id(p, 'record-row-link').click(), /mode=all&period=30&board=all$/, { from: 'row', mode: 'all' }, { pro: true, states: '' }));
        // the sheet closes three ways
        for (const [n, shut] of [['X', async (p: Page) => { await p.getByRole('button', { name: 'Close' }).filter({ visible: true }).last().click(); }], ['outside', async (p: Page) => { await p.mouse.click(w / 2, 8); }], ['Escape', async (p: Page) => { await p.keyboard.press('Escape'); }], ['swipe', async (p: Page) => { const r = (await id(p, 'sheet-head').boundingBox())!; await p.mouse.move(r.x + 60, r.y + 20); await p.mouse.down(); await p.mouse.move(r.x + 60, r.y + 70, { steps: 4 }); await p.mouse.move(r.x + 60, r.y + 170, { steps: 5 }); await p.mouse.up(); }]] as const) {
          const p = await open(M.base + '/home', { w, h, pro: true }); await sheet(p); ok(`${at} sheet opens`, await id(p, 'yesterday-sheet').count() === 1); ok(`${at} yesterday_open fires`, JSON.stringify(p.seen.find(x => x[0] === 'yesterday_open')?.[1]) === '{"board":"evening","pro":"true"}', p.seen); await shut(p); await p.waitForTimeout(700); ok(`${at} sheet closes by ${n}`, await id(p, 'yesterday-sheet').count() === 0); await close(p);
        }
        { const p = await open(M.base + '/home', { w, h, pro: true }); await sheet(p); await p.getByText("See how it's scored").click(); await p.waitForTimeout(600); const four = p.getByText('Analysis, not a prediction.'); ok(`${at} the scoring sheet opens`, await four.isVisible()); await p.keyboard.press('Escape'); await p.waitForTimeout(700); ok(`${at} Escape closes the top sheet only`, await id(p, 'yesterday-sheet').count() === 1 && !(await four.isVisible())); await close(p); }
        // BEST-BOARD-1: the best board first, three tabs, and what Free may see before and after 8:30 AM
        for (const [who, o] of [['pro', { pro: true }], ['free after', { pro: false, et: '10:00' }], ['free before', { pro: false, et: '07:50', held: true }]] as const) {
          const p = await open(M.base + '/home', { w, h, ...o }); ok(`${at} ${who}: the button names Evening`, /Yesterday's best: Evening/.test(await id(p, 'yesterday-results').innerText())); await sheet(p);
          const six = await id(p, 'pro-frame').innerText(), cov = await p.getByTestId('covered-tile').count(); ok(`${at} ${who}: digits only where open`, who === 'free before' ? cov === 6 && !/\d{3}/.test(six) : cov === 0 && (six.match(/\b\d{3}\b/g) ?? []).length === 6, six);
          ok(`${at} ${who}: the lines`, (await p.getByTestId('opens-line').count() === 1) === (who === 'free before') && (await p.getByTestId('had-line').count()) === 1 && (await p.getByTestId('best-get-pro').count() === 1) === (who !== 'pro'));
          ok(`${at} ${who}: no sideways scroll`, await wide(p) <= 0); await p.getByTestId('best-tabs').getByText('All-Day').click(); await p.waitForTimeout(150); ok(`${at} ${who}: the All-Day tab, no frame`, await p.getByTestId('graded-tile').count() === 6 && await p.getByTestId('pro-frame').count() === 0);
          if (who === 'free after') { await p.getByTestId('best-tabs').getByText('Evening').click(); await id(p, 'best-get-pro').click(); await p.waitForTimeout(500); ok(`${at} Get Pro: its event, then the Pro sheet`, p.seen.some(x => x[0] === 'best_get_pro') && await p.getByText(/\$4\.99/).filter({ visible: true }).count() > 0, p.seen); }
          await close(p);
        }
        // state mode
        for (const pro of [true, false]) {
          const p = await open(M.base + '/track-record?mode=state&period=30', { w, h, pro, states: 'FL' });
          const lit = await p.getByTestId('row-lit').allInnerTexts(); ok(`${at} only Florida lights`, lit.length > 0 && lit.every(x => /FL/.test(x)), lit); ok(`${at} a run of no-match days is one line`, (await p.getByTestId('record-quiet').allInnerTexts()).some(x => / – .* · no Florida match/.test(x)));
          const r = id(p, 'record-row').first(); ok(`${at} row is about 56 px`, (await r.boundingBox())!.height <= 66, await r.boundingBox()); await r.click(); ok(`${at} a tap opens the full cards`, await p.getByTestId('row-full').count() >= 1); await r.click(); ok(`${at} a tap again closes them`, await p.getByTestId('row-full').count() === 0);
          ok(`${at} never asks past the window`, p.asked.every(x => x >= day(-44)), p.asked); ok(`${at} 30 days a load`, p.asked.filter(x => x >= day(-30)).length === p.asked.length, p.asked);
          await p.mouse.move(w / 2, h / 2); await p.mouse.wheel(0, 1200); await p.waitForTimeout(400);
          await close(p);
        }
        { const p = await open(M.base + '/track-record', { w, h, pro: true }); const o = await id(p, 'record-top').first().evaluate(e => [...e.querySelectorAll('[role=heading]')].map(x => { const r = document.createRange(); r.selectNodeContents(x); return r.getClientRects().length; })); ok(`${at} the title does not wrap`, o[0] === 1, o); await p.mouse.move(w / 2, h / 2); await p.mouse.wheel(0, 900); await p.waitForTimeout(400); ok(`${at} scrolled: one line`, await id(p, 'record-bar').count() === 1); await id(p, 'record-bar').click(); await p.waitForTimeout(200); ok(`${at} a tap opens the controls`, await id(p, 'record-panel').count() === 1); await close(p); }
        // the explainer, all three places
        for (const [n, u, sel] of [['app', M.base + '/track-record?mode=state', '[data-testid=stamp-state]'], ['site', S.base + '/', '[data-zk]'], ['record', S.base + '/record/michigan/', '[data-zk]'], ['join', J.base + '/', '[data-zk]']] as const) {
          const box = n === 'app' ? '[data-testid=zk30-explainer]' : 'dialog[open]';
          for (const how of ['X', 'outside', 'Escape'] as const) {
            const p = await open(u, { w, h, pro: true }), stamp = p.locator(sel).filter({ visible: true }).first(); ok(`${at} ${n} one stamp`, await p.locator(sel).filter({ visible: true }).count() === 1); ok(`${at} ${n} stamp 44 px`, (await stamp.boundingBox())!.height >= 43.5); ok(`${at} ${n}: no sideways scroll`, await wide(p) <= 0, await wide(p));
            await stamp.click(); await p.waitForTimeout(250); const d = p.locator(box); ok(`${at} ${n} opens`, await d.count() === 1); const words = (await d.innerText()).replace(/\s+/g, ' ');
            ok(`${at} ${n} words`, words.includes("ZK30 State Mode") && words.includes("One state at a time. Thirty signals a day, each scored only on that state's own Pick 3 draws.") && words.includes('Coming soon.') && !/\d{3}/.test(words), words);
            const r = (await d.boundingBox())!; ok(`${at} ${n} fits the screen`, r.x >= 0 && r.x + r.width <= w && r.y >= 0 && r.y + r.height <= h, r);
            ok(`${at} ${n} event`, p.seen.some(x => x[0] === 'zk30_explainer_open' && !!(x[1] as { from?: string })?.from), p.seen);
            if (n !== 'app') ok(`${at} ${n} outline only for a known state`, await d.locator('svg').count() === (n === 'record' ? 1 : 0)); else ok(`${at} app outline`, await d.getByTestId('zk30-outline').count() === 1);
            for (let i = 0; i < 4; i++) await p.keyboard.press('Tab'); ok(`${at} ${n} focus stays inside`, await p.evaluate(s => { const a = document.activeElement; return !a || a === document.body || !!a.closest(s) || !!document.querySelector(s)?.closest('[aria-modal]')?.contains(a); }, box));
            if (how === 'Escape') await p.keyboard.press('Escape'); else if (how === 'outside') await p.mouse.click(4, 4); else await d.getByRole('button', { name: 'Close' }).last().click();
            await p.waitForTimeout(250); ok(`${at} ${n} closes by ${how}`, await p.locator(box).count() === 0); await close(p);
          }
        }
        for (const u of ['/', '/record/', '/record/michigan/', '/record/michigan/2/', '/michigan/', '/today/', '/pro/']) { const p = await open(S.base + u, { w, h }); ok(`${at} ${u} no sideways scroll`, await wide(p) <= 0, await wide(p)); await close(p); }
      }
    }
    await b.close(); console.log(`${E}: ${good} passed, ${bad} failed so far`);
  }
  M.stop(); S.stop(); J.stop(); if (CHECK) { console.log(bad ? `FAILED ${bad} of ${good + bad}` : `OK ${good} checks`); process.exitCode = bad ? 1 : 0; }
})();
