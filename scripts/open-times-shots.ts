/**
 * OPEN-TIMES-1 part A: the member app one step before and after a board opens, with made-up rows, in both browser engines.
 *   npx tsx scripts/open-times-shots.ts <member build (EXPO_PUBLIC_ANALYTICS_LIVE=1 and any *.supabase.co address)> <out>
 * The stand-in server answers by the page's own clock and the one clock file, so a board shows here only when the real one would send it.
 * Checks: no digit of a closed board on the page; the board opens by itself, with no reload; the count goes out once with tier, board, minutes.
 */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import { chromium, webkit, type Page } from 'playwright';
import { FREE_TIME, PRO_TIME, opensAt, type OpenScope } from '../constants/openTimes';
import { sampleAnswer, today } from './member-sample';

const [, , DIR, OUT] = process.argv;
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.json': 'application/json' };
let bad = 0, good = 0; const ok = (what: string, pass: boolean, got?: unknown) => { if (pass) good++; else { bad++; console.log('FAIL', what, got ?? ''); } };
const at = (t: string) => new Date(`${today}T${t}:00-05:00`);
type Row = { slate_date: string; scope: OpenScope; rank: number | null; posted_order: string };
const six = (sampleAnswer('member_boards', { p_from: today, p_to: today }, true) as Row[]);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = http.createServer((q, r) => { const p = decodeURIComponent((q.url ?? '/').split('?')[0]); let f = path.join(DIR, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(DIR, p + '.html')) ? path.join(DIR, p + '.html') : path.join(DIR, 'index.html'); r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'text/plain' }); fs.createReadStream(f).pipe(r); });
  await new Promise<void>(d => srv.listen(0, d)); const base = `http://localhost:${(srv.address() as { port: number }).port}`;
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch(), E = engine.name();
    const open = async (url: string, o: { pro: boolean; et: string; w?: number; h?: number; noScores?: boolean; waits?: boolean }) => {
      const c = await b.newContext({ viewport: { width: o.w ?? 390, height: o.h ?? 844 }, deviceScaleFactor: 2, colorScheme: 'dark', ...(E === 'chromium' && !o.w ? { isMobile: true, hasTouch: true } : {}) });
      const seen: [string, Record<string, string>][] = []; let loads = 0, page: Page | null = null;
      await c.exposeFunction('hmSeen', (n: string, p: Record<string, string>) => { seen.push([n, p]); });
      await c.addInitScript(() => { const w = window as never as Record<string, unknown>; w.hmv = (n: string, p: unknown) => { void (w.hmSeen as (n: string, p: unknown) => void)(n, p); }; localStorage.setItem('hm:theme-mode', 'dark'); localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'sample', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'sample@example.com' })); });
      await c.clock.install({ time: at(o.et) });
      await c.route(u => u.hostname !== 'localhost' && !u.hostname.endsWith('supabase.co'), r => r.abort());
      await c.route(u => u.hostname.endsWith('supabase.co'), async r => {
        const fn = new URL(r.request().url()).pathname.split('/').pop(); let body = {}; try { body = JSON.parse(r.request().postData() ?? '{}'); } catch { /* none */ }
        const now = await page!.evaluate(() => Date.now()).catch(() => at(o.et).getTime()), isOpen = (x: { slate_date: string; scope: OpenScope }) => now >= opensAt(o.pro ? 'pro' : 'free', x.slate_date, x.scope);
        if (fn === 'member_covered_scores' && o.noScores) return r.fulfill({ status: 404, contentType: 'application/json', body: '{"message":"no such function"}' });
        let a = sampleAnswer(fn, body, o.pro);
        if (fn === 'member_boards' || fn === 'member_covered_scores') a = (a as Row[]).filter(x => isOpen(x) === (fn === 'member_boards'));
        if (fn === 'member_matches' || fn === 'member_results') a = (a as { slate_date?: string; date_et?: string }[]).filter(x => (x.slate_date ?? x.date_et) !== today);   // before noon: no draw of today yet
        if (fn === 'member_triple') a = { n: null };
        const text = JSON.stringify(a);
        return r.fulfill({ status: 200, contentType: 'application/json', body: text });
      });
      const p = page = await c.newPage(); p.on('load', () => { loads++; }); p.on('pageerror', e => ok(`${E} ${url} no script error`, false, String(e).slice(0, 200)));
      await p.goto(base + url, { waitUntil: 'load' }); await p.waitForTimeout(2200);
      return { p, seen, loads: () => loads, close: () => c.close(), text: () => p.evaluate(() => document.body.innerText) };
    };
    const name = (n: string) => path.join(OUT, `${n}__${E}_390.png`);
    const digits = (t: string, sc: OpenScope) => six.filter(x => x.scope === sc && new RegExp(`(^|\\D)${x.posted_order.split('').join('[\\s-]*')}(\\D|$)`).test(t)).length;

    for (const pro of [false, true]) {
      const line = `Today's boards open at ${pro ? PRO_TIME : FREE_TIME.allday} in the app.`, et = pro ? '08:12' : '09:12', who = pro ? 'pro' : 'free';
      for (const [screen, url] of [['home', '/home'], ['slates', '/slates'], ['results', `/results/all?date=${today}`]] as const) {
        const x = await open(url, { pro, et, h: screen === 'home' ? 1500 : 844 });
        if (pro && screen !== 'results') { await x.p.getByText('All Day', { exact: false }).filter({ visible: true }).first().click(); await x.p.waitForTimeout(500); }
        const t = await x.text();
        ok(`${E} ${who} ${screen} before: the line and both times`, t.includes(line) && t.includes(`Pro: ${PRO_TIME} · Free: ${FREE_TIME.allday}`), t.slice(0, 300));
        ok(`${E} ${who} ${screen} before: a countdown`, /Opens in 1[78]:\d\d/.test(t), t.match(/Opens in [\d:]*/)?.[0]);
        ok(`${E} ${who} ${screen} before: six scores`, (t.match(/ZK6 score\b/g) ?? []).length >= 6);
        ok(`${E} ${who} ${screen} before: no digit of today's All-Day board`, digits(t, 'allday') === 0);
        ok(`${E} ${who} ${screen} before: no sideways scroll`, await x.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        ok(`${E} ${who} ${screen} before: nothing counted`, !x.seen.some(s => s[0] === 'board_open_view'));
        if (screen !== 'results') await x.p.screenshot({ path: name(`${who}_${screen}_before`) });
        if (screen === 'home') ok(`${E} ${who} the 30-day line does not call an older board today's`, /latest\s*\d+/.test(t) && !/today\s*\d+\s*·\s*avg/.test(t)); if (screen === 'home') ok(`${E} ${who} yesterday's results and the record are there`, (await x.p.getByTestId('yesterday-results').count()) > 0 && (await x.p.getByTestId('record-row-link').count()) > 0);
        // the moment it opens: nobody touches the page
        await x.p.clock.fastForward(17 * 60_000 + 40_000); await x.p.waitForTimeout(22_000); const after = await x.text();
        ok(`${E} ${who} ${screen} opens by itself`, digits(after, 'allday') >= 5 && !after.includes(line), [digits(after, 'allday'), after.slice(0, 200)]);
        ok(`${E} ${who} ${screen} no reload`, x.loads() === 1, x.loads());
        if (screen !== 'results') { const ev = x.seen.filter(s => s[0] === 'board_open_view').map(s => s[1]); ok(`${E} ${who} ${screen} counted once`, ev.length === 1 && ev[0].tier === who && ev[0].board === 'allday' && ev[0].min === '0', ev); await x.p.screenshot({ path: name(`${who}_${screen}_after`) }); }
        await x.close();
      }
      const n = await open('/home', { pro, et, noScores: true }); await n.p.getByText('All Day', { exact: false }).filter({ visible: true }).first().click(); await n.p.waitForTimeout(500); const t = await n.text(); ok(`${E} ${who} no scores on the server yet: the tiles stay, no score, no error`, t.includes(line) && !t.includes('ZK6 score\n') && (await n.p.getByTestId('opening-tiles-allday').count()) > 0); await n.close();
      const w = await open('/home', { pro, et, w: 1280, h: 1000 }), wt = await w.text(); ok(`${E} ${who} wide: the line once, no digit`, wt.split(line).length === 2 && digits(wt, 'allday') + digits(wt, 'midday') + digits(wt, 'evening') === 0, wt.split(line).length); if (E === 'chromium') await w.p.screenshot({ path: path.join(OUT, `${who}_home_before__wide_1280.png`) }); await w.close();
    }
    const e = await open('/slates', { pro: false, et: '08:10' }); await e.p.getByText('Midday', { exact: false }).first().click(); await e.p.waitForTimeout(600); const et = await e.text(); ok(`${E} free midday at 8:10: opens to Pro, not "open to Pro now"`, et.includes(`Opens to Pro at ${PRO_TIME}`) && !et.includes('Open to Pro now'), et.slice(0, 300)); await e.close();
    await b.close();
  }
  srv.close(); console.log(`${good} checks pass, ${bad} fail`); process.exit(bad ? 1 : 0);
})();
