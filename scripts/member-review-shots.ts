/**
 * Web app review pictures (Ledger work order 2026-12-15 3:40 PM, A1). SAMPLE rows only: no sign-in, no server.
 * Every screen, in each inner state, Free and Pro, 390 and 1280 wide, dark and light.
 *
 *   bash scripts/build-member-web.sh <built-dir>
 *   npx tsx scripts/member-review-shots.ts <built-dir> docs/m5_review_shots [screen ...]
 *
 * File names read in order:  NN_screen__state__tier__width__theme.png   ("_full" = the whole screen on a tall window)
 * States: open (rows present; for Free this is also the covered state of Pro content), loading (the calls never answer),
 * error (the calls fail), empty (the calls answer with no rows). It prints one line per picture and a JSON summary.
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';
import { sampleAnswer, today } from './member-sample';

const [dir, out, ...only] = process.argv.slice(2);
if (!dir || !out) { console.error('usage: member-review-shots.ts <built-dir> <out-dir> [screen ...]'); process.exit(1); }
const SCREENS: [string, string, string?][] = [
  ['home', '/home'], ['slates', '/slates'], ['number-none', `/number?n=681&board=allday&date=${today}`], ['check', '/check'], ['check-answer', '/check?n=580'],
  ['results', '/results'], ['numbers', '/numbers'], ['record', '/track-record'], ['replay', '/replay'], ['patterns', '/patterns'], ['patterns-number', '/patterns?n=580'],
  ['budget', '/budget'], ['learn', '/learn'], ['account', '/my-account'],
  // inner views reached by a tap (third item: the control's words, tapped in turn); pictured in the open state only.
  // WEB-2 section 1: the all-states filters and display choices are in the Filter sheet, so those taps open it first.
  ['number-intel', `/number?date=${today}&board=allday&n=2`], ['number-pairs', `/number?date=${today}&board=allday&n=2`, 'PAIRS'], ['number-action', `/number?date=${today}&board=allday&n=2`, 'ACTION'],
  ['check-answer-shown', '/check?n=580', 'Check'], ['slates-list', '/slates', 'List'], ['slates-matches', '/slates', 'Matches'], ['slates-more', '/slates', 'More'],
  ['patterns-frequency', '/patterns', '📊 Frequency'],
  // P1/P2 (Ledger 4:26 PM): each board tab on Home and Slates, the Pro sheet, the all-day grid (it carries a match stamp)
  ['home-midday', '/home', '☀️ Midday'], ['home-evening', '/home', '🌙 Evening'], ['slates-midday', '/slates', '☀️ Midday'], ['slates-allday', '/slates', '◈ All Day'],
  ['pro-sheet', '/home', 'Free · See Pro'], ['home-more', '/home', '@More'],   // '@' = a control named only by its label (WEB-2 section 1: the More menu) ['draws', '/draws?n=274'],
  // M5-R (Ledger 7:39 PM, part C): the Results tab. 'results' above is R1.
  ['results-state', '/results/florida'], ['results-state-multi', '/results/texas'], ['results-past', '/results/florida/past/' + today.slice(0, 7)], ['results-calendar', '/results/florida/calendar/' + today.slice(0, 7)],
  ['results-all', '/results/all'], ['results-all-day', '/results/all?date=' + new Date(Date.parse(today + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10)],
  ['results-all-trace', '/results/all?date=' + new Date(Date.parse(today + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10), '5-8-8'], ['results-all-sorted', '/results/all?date=' + new Date(Date.parse(today + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10), 'Filter,Sorted,Done'], ['results-all-doubles', '/results/all?date=' + new Date(Date.parse(today + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10), 'Filter,Doubles,Done'], ['results-all-triples', '/results/all?date=' + new Date(Date.parse(today + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10), 'Filter,Triples,Done'], ['results-all-multi', '/results/all?date=' + new Date(Date.parse(today + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10), 'Filter,Drawn in 2+ states,Done'],
  ['results-all-compact', '/results/all?date=' + new Date(Date.parse(today + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10), 'Filter,Compact table,Done'], ['results-all-strip-midday', '/results/all', 'Midday board'], ['results-all-datepick', '/results/all', 'Choose a day'], ['results-all-filter', '/results/all', 'Filter'], ['how-to-play', '/how-to-play'], ['how-to-play-other', '/how-to-play?s=GA'], ['slates-display', '/slates', '@Slate display controls'], ['my-plays', '/my-plays'], ['my-plays-calendar', '/my-plays', 'Calendar'], ['my-plays-states', '/my-plays', 'By state'], ['play-sheet', `/number?date=${today}&board=allday&n=2`, 'ACTION,I played this'], ['home-yesterday-evening', '/home', 'Evening board'], ['results-state-trace', '/results/florida', '833'],
];
const STATES = ['open', 'loading', 'error', 'empty'] as const;
// SHOT_WIDTHS="390x844x2,1024x768x1" picks other widths; SHOT_AT="22:00" takes the pictures at that Eastern time (December: UTC-5) instead of 10:00 AM.
const WIDTHS: [number, number, number][] = process.env.SHOT_WIDTHS
  ? process.env.SHOT_WIDTHS.split(',').map((x: string) => x.split('x').map(Number) as [number, number, number])
  : [[390, 844, 2], [1280, 800, 1]];   // width, height, pixel ratio
const SHOT_AT = /^\d\d:\d\d$/.test(process.env.SHOT_AT ?? '') ? new Date(Date.parse(`${today}T${process.env.SHOT_AT}:00-05:00`)) : null;
const TALL: Record<number, number> = { 390: 6000, 1280: 4000 };
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let f = path.join(dir, p);
  if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
const ALWAYS = new Set(['member_access', 'profiles', 'pro_entitlements']);   // the gate's own calls: a screen's state is about its rows
const EMPTY: Record<string, unknown> = { member_boards: [], member_matches: [], member_results: [] };

(async () => {
  await new Promise<void>(r => server.listen(0, r));
  const base = `http://localhost:${(server.address() as { port: number }).port}`;
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const log: Record<string, unknown>[] = [];
  const shoot = async (o: { n: number; screen: string; addr: string; state: string; tier: string; w: number; h: number; dpr: number; theme: string; signedIn: boolean; act?: (page: import('playwright').Page) => Promise<void> }) => {
    const pro = o.tier === 'pro';
    const ctx = await browser.newContext({ viewport: { width: o.w, height: o.h }, deviceScaleFactor: o.dpr, isMobile: o.w < 600, hasTouch: o.w < 600, colorScheme: o.theme as 'dark' | 'light', ...(process.env.SHOT_REDUCED ? { reducedMotion: 'reduce' as const } : {}) });   // SHOT_REDUCED=1: as a device set to reduce motion
    // The pictures are taken at 10:00 AM Eastern on the sample day: after Pro's boards open, before Midday and Evening open to Free.
    await ctx.clock.setFixedTime(SHOT_AT ?? new Date(today + 'T15:00:00Z'));
    await ctx.addInitScript(([theme, signedIn]) => {
      try { void localStorage; } catch { return; }                              // a blank or blocked page has no storage
      localStorage.setItem('hm:theme-mode', theme as string);
      if (signedIn) localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'sample', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'sample@example.com' }));
    }, [o.theme, o.signedIn] as const);
    await ctx.route(u => u.hostname.endsWith('supabase.co'), async route => {
      const fn = new URL(route.request().url()).pathname.split('/').pop();
      const body = (() => { try { return JSON.parse(route.request().postData() ?? '{}'); } catch { return {}; } })();
      const json = (x: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) });
      if (fn === 'otp') return o.state === 'error' ? json({ msg: 'sample failure' }, 500) : json({});
      if (!ALWAYS.has(fn ?? '')) {
        if (o.state === 'loading') return;                                   // never answers
        if (o.state === 'error') return json({ message: 'sample failure' }, 500);
        if (o.state === 'empty' && fn && fn in EMPTY) return json(EMPTY[fn]);
      }
      return json(sampleAnswer(fn, body, pro));
    });
    // Nothing leaves this machine: a link out of the app (a Free member sent to the site's Pro page) is stopped and written down.
    let sentTo = '';
    await ctx.route(u => u.hostname !== 'localhost' && !u.hostname.endsWith('supabase.co'), route => { if (route.request().isNavigationRequest() && !sentTo) sentTo = route.request().url(); return route.abort(); });
    const page = await ctx.newPage(); const errs: string[] = [];
    page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
    await page.goto(base + o.addr, { waitUntil: 'load' }).catch(() => undefined);
    await page.waitForTimeout(o.state === 'error' ? 4500 : 2200);
    if (o.act) await o.act(page).catch(e => errs.push('act: ' + String(e).slice(0, 120)));
    const away = !!sentTo || !page.url().startsWith(base);
    const name = `${String(o.n).padStart(2, '0')}_${o.screen}__${o.state}__${o.tier}__${o.w}__${o.theme}`;
    const rec: Record<string, unknown> = { name, landed: away ? (sentTo || page.url()) : new URL(page.url()).pathname, errors: errs };
    if (!away) {
      // measured faults: sideways overflow, and controls smaller than 44 px
      Object.assign(rec, await page.evaluate(() => {
        const small: string[] = []; let drawnSmall = 0;
        document.querySelectorAll('a,button,[role=button],[role=link],[role=tab],[role=switch],input,select').forEach(el => {
          const r = (el as HTMLElement).getBoundingClientRect();
          if (!(r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5))) return;
          drawnSmall += 1;
          // 1.7: the tap area may be wider than the drawn control. Probe 21 px out from the centre on each side that is short.
          const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          const pts: [number, number][] = [];
          if (r.height < 43.5) pts.push([cx, cy - 21], [cx, cy + 21]);
          if (r.width < 43.5) pts.push([cx - 21, cy], [cx + 21, cy]);
          const inView = pts.filter(([x, y]) => x >= 0 && y >= 0 && x < window.innerWidth && y < window.innerHeight);
          const takesTap = el.tagName !== 'INPUT' && inView.length > 0 && inView.every(([x, y]) => { const hit = document.elementFromPoint(x, y); return !!hit && (hit === el || el.contains(hit)); });
          if (!takesTap) small.push(`${((el as HTMLElement).innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 24)} ${Math.round(r.width)}x${Math.round(r.height)}`);
        });
        return { overflowX: document.documentElement.scrollWidth - window.innerWidth, small: [...new Set(small)].slice(0, 12), smallCount: small.length, drawnSmall };
      }));
      rec.text = (await page.innerText('body')).split('\n').map(t => t.trim()).filter(Boolean);   // every line on screen, for the word check
      if (process.env.TEXT_ONLY) { log.push(rec); console.log(`✓ ${name} (text)`); await ctx.close(); return; }
      await page.screenshot({ path: path.join(out, name + '.png') });
      if (o.state === 'open') {
        // 1.10: the whole screen at the height of its content, not a fixed tall window.
        await page.setViewportSize({ width: o.w, height: (TALL[o.w] ?? 4000) }); await page.waitForTimeout(400);
        const bottom = await page.evaluate(tall => { let b = 0; document.querySelectorAll('body *').forEach(el => { const r = (el as HTMLElement).getBoundingClientRect(); if (r.width > 0 && r.height > 0 && r.height < tall - 200 && r.bottom < tall - 96 && ((el as HTMLElement).innerText || el.tagName === 'IMG' || el.tagName === 'svg')) b = Math.max(b, r.bottom); }); return b; }, (TALL[o.w] ?? 4000));
        await page.setViewportSize({ width: o.w, height: Math.max(o.h, Math.min((TALL[o.w] ?? 4000), Math.ceil(bottom) + 110)) }); await page.waitForTimeout(400);
        await page.screenshot({ path: path.join(out, name + '_full.png') });
      }
    }
    log.push(rec);
    console.log(`${errs.length ? '✗' : away ? '→' : '✓'} ${name}${away ? '  sent to ' + rec.landed : ''}${errs.length ? '  ' + errs[0] : ''}`);
    await ctx.close();
  };
  const want = (s: string) => !only.length || only.includes(s);
  const jobs: Parameters<typeof shoot>[0][] = [];
  // SHOT_THEMES=dark keeps one theme; SHOT_OPEN_ONLY=1 takes the open state only (WEB-2 section 5: every tab and sheet).
  for (const [w, h, dpr] of WIDTHS) for (const theme of (process.env.SHOT_THEMES ?? 'dark,light').split(',')) {
    if (process.env.TEXT_ONLY && (w !== 390 || theme !== 'dark')) continue;   // the words are the same at every width and theme
    // 01: the sign-in page, a visitor (no session)
    if (want('sign-in')) {
      const base1 = { n: 1, screen: 'sign-in', addr: '/sign-in', tier: 'visitor', w, h, dpr, theme, signedIn: false };
      jobs.push({ ...base1, state: 'open' });
      const send = (email: string) => async (page: import('playwright').Page) => { await page.locator('input').first().fill(email); await page.keyboard.press('Enter'); await page.waitForTimeout(1500); };
      jobs.push({ ...base1, state: 'sent', act: send('sample@example.com') });
      jobs.push({ ...base1, state: 'bad-address', act: send('not-an-address') });
      jobs.push({ ...base1, state: 'error', act: send('sample@example.com') });
    }
    for (const tier of ['free', 'pro']) for (const [i, [screen, addr, taps]] of SCREENS.entries()) {
      if ((tier === 'pro' && (screen === 'pro-sheet' || screen === 'home-yesterday-evening')) || (tier === 'free' && (screen === 'patterns-frequency' || screen === 'my-plays-calendar' || screen === 'my-plays-states'))) continue; // a view only the other tier has
      if (!want(screen)) continue;
      const act = taps ? async (page: import('playwright').Page) => { for (const t of taps.split(',')) { await (t.startsWith('@') ? page.getByLabel(t.slice(1), { exact: true }) : page.getByText(t, { exact: true })).first().click({ timeout: 6000 }); await page.waitForTimeout(1200); } } : undefined;
      for (const state of taps || screen === 'number-intel' || process.env.SHOT_OPEN_ONLY ? (['open'] as const) : STATES) jobs.push({ n: i + 2, screen, addr, state, tier, w, h, dpr, theme, signedIn: true, act });
    }
  }
  let next = 0;
  await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 3) }, async () => { while (next < jobs.length) await shoot(jobs[next++]); }));
  log.sort((a, b) => String(a.name).localeCompare(String(b.name)));
  fs.writeFileSync(path.join(out, '_measured.json'), JSON.stringify(log, null, 1));
  await browser.close(); server.close();
})();
