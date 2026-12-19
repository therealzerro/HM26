/**
 * OPEN-TIMES-1 part B in a real browser, made-up rows only: a page built at 9:29 AM and left open turns over at 9:30 by itself; a page built the evening before
 * shows today's board after 9:30; the join card opens. Chromium and WebKit at 390. No network: site-board and the bot check are stand-ins.
 *   npx tsx scripts/open-times-site-check.ts docs/open_times
 */
process.env.SITE_TURNSTILE_SITE_KEY = process.env.JOIN_TURNSTILE_SITE_KEY = process.env.JOIN_LOGIN_TURNSTILE_SITE_KEY = 'sample000000000000000000';
import fs from 'fs'; import os from 'os'; import path from 'path'; import http from 'http';
import { chromium, webkit } from 'playwright';
import { EXACT, TODAY, recordSampleFile } from './record-sample';

(async () => {
  const { buildSite, writeSite } = await import('../site/build'); const { buildJoin } = await import('../join/build');
  const out = process.argv[2] ?? 'docs/open_times', f = recordSampleFile({ best: true }), raw = JSON.parse(fs.readFileSync(f, 'utf8'));
  const at = (d: string, t: string) => new Date(`${d}T${t}:00-05:00`), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ots-')), fails: string[] = [];
  writeSite(buildSite({ now: at(TODAY, '09:29'), fixtures: f, index: true }), path.join(tmp, 'shut')); writeSite(buildSite({ now: at(EXACT, '23:30'), fixtures: f, index: true }), path.join(tmp, 'old'));
  const J = buildJoin({}); for (const [k, v] of Object.entries(J.files)) { const p = path.join(tmp, 'join', k); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, v); }
  const six = raw.boards.filter((b: { slate_date: string; scope: string }) => b.slate_date === TODAY && b.scope === 'allday'), eve = raw.boards.filter((b: { slate_date: string; scope: string }) => b.slate_date === EXACT && b.scope === 'evening');
  const today = { date: TODAY, set_at: `${TODAY}T12:31:00Z`, before: true, member: false, rows: [{ rank: 1, n: six[0].posted_order, e: six[0].energy }] };
  const best = { date: EXACT, scope: 'evening', rows: eve.map((b: { rank: number; posted_order: string; energy: number }) => ({ rank: b.rank, n: b.posted_order, e: b.energy })), finds: raw.matches.filter((m: { slate_date: string; scope: string }) => m.slate_date === EXACT && m.scope === 'evening').map((m: { rank: number; jurisdiction: string; session: string; match_type: string }) => [m.rank, m.jurisdiction, m.session, m.match_type]) };
  const srv = http.createServer((q, r) => { const u = new URL(q.url ?? '/', 'http://x'), [, site, ...rest] = u.pathname.split('/'); let p = path.join(tmp, site, rest.join('/')); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { r.statusCode = 404; r.end(); return; } r.setHeader('content-type', p.endsWith('.html') ? 'text/html' : p.endsWith('.js') ? 'text/javascript' : p.endsWith('.json') ? 'application/json' : 'application/octet-stream'); r.end(fs.readFileSync(p)); });
  await new Promise<void>(r => srv.listen(0, r)); const port = (srv.address() as { port: number }).port;
  for (const [name, engine] of [['chromium', chromium], ['webkit', webkit]] as const) {
    const b = await engine.launch();
    const open = async (site: string, when: Date, page = '/') => {
      const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), p = await c.newPage(); let asked = 0;
      await p.clock.install({ time: when });
      await p.route('**/*', r => { const u = new URL(r.request().url()); const now = clock.now;
        if (u.pathname.endsWith('/site-board') || u.pathname === '/board') { asked++; const ok = now >= at(TODAY, '09:30').getTime(), x = u.searchParams.get('best'); return r.fulfill({ status: ok ? 200 : 404, json: ok ? (x ? (x === 'evening' ? best : { error: 'none' }) : today) : { error: 'none' }, headers: { 'access-control-allow-origin': '*' } }); }
        if (u.hostname === 'own.local' || u.pathname === '/proof.json') { const g = path.join(tmp, u.pathname === '/proof.json' ? 'shut' : site, u.pathname.endsWith('/') ? `${u.pathname}index.html` : u.pathname); return fs.existsSync(g) ? r.fulfill({ path: g, headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: 404, body: '' }); }
        return r.abort(); });
      const clock = { now: when.getTime() }; const errs: string[] = []; p.on('pageerror', e => errs.push(e.message));
      await p.goto(`http://localhost:${port}/${site}${page}`.replace(`localhost:${port}/${site}`, 'own.local'), { waitUntil: 'load' });
      return { p, c, clock, errs, asked: () => asked, to: async (ms: number) => { clock.now += ms; await p.clock.runFor(ms); await p.waitForTimeout(300); } };
    };
    const check = (what: string, ok: boolean) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${what}`); if (!ok) fails.push(`${name} ${what}`); };
    const text = (x: { p: import('playwright').Page }, s: string) => x.p.locator(s).first().innerText().catch(() => '');
    const h = await open('shut', at(TODAY, '09:29')); await h.p.waitForTimeout(400);
    check('home 9:29: both closed, no question asked', h.asked() === 0 && !(await text(h, '[data-best] .tiles')).includes(eve[0].posted_order) && (await h.p.locator('[data-old]').first().isVisible()));
    const shot = async (n: string) => { for (const [k, s] of [['today', '[data-card] .bcard'], ['best', '[data-best]']]) await h.p.locator(s).first().screenshot({ path: path.join(out, `home_${k}_${n}_${name}_390.png`) }); };
    await shot('0929'); await h.to(65_000); await h.to(1_000);
    const best1 = await text(h, '[data-best] .tiles');
    check("home 9:30, the page left open: yesterday's Evening is open", eve.every((e: { posted_order: string }) => best1.includes(e.posted_order)) && /STRAIGHT · MICHIGAN/i.test(best1));
    const card = await text(h, '[data-card] .tiles'); check("today's first number is open, the other five covered", card.includes(six[0].posted_order) && (await h.p.locator('[data-card] .tl.cv').count()) === 5 && six.slice(1).every((s: { posted_order: string }) => !card.includes(s.posted_order)));
    check('no sideways scroll, no page error', (await h.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) && !h.errs.length); if (h.errs.length) console.log(h.errs);
    await shot('0930'); await h.c.close();
    const o = await open('old', at(TODAY, '09:31'), '/today/'); await o.p.waitForTimeout(500); const ot = await text(o, '[data-card] .tiles');
    check("a page built the evening before shows today's board and date", ot.includes(six[0].posted_order) && (await text(o, '[data-td]')).includes('December 18') && (await o.p.locator('[data-card] .tl').count()) === 6 && !o.errs.length); await o.c.close();
    for (const [t, want] of [['09:29', false], ['09:31', true]] as const) { const j = await open('join', at(TODAY, t)); await j.p.waitForTimeout(600); const pl = await text(j, '[data-pl]'); check(`join ${t}: ${want ? 'open' : 'covered'}`, (await j.p.locator('[data-pf]').isVisible()) && pl.includes(eve[0].posted_order) === want && !j.errs.length); if (j.errs.length) console.log(j.errs); await j.p.locator('[data-pf]').screenshot({ path: path.join(out, `join_${t.replace(':', '')}_${name}_390.png`) }).catch(() => {}); await j.c.close(); }
    await b.close();
  }
  srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); if (fails.length) { console.error(`FAILED: ${fails.length}`); process.exit(1); } console.log('all pass');
})();
