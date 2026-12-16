/**
 * MKT-114 check and pictures. SAMPLE rows only: no sign-in, no server, nothing leaves this machine.
 *   npx tsx scripts/mkt114-shots.ts <built member app> <built site> <folder of covers named by id> <out>
 * It counts every request to another company before and after the tap, and fails if there is one before.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { chromium, type BrowserContext } from 'playwright';
import { sampleAnswer, today } from './member-sample';

const [app, site, covers, out] = process.argv.slice(2);
if (!out) { console.error('usage: mkt114-shots.ts <app> <site> <covers> <out>'); process.exit(1); }
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.webp': 'image/webp', '.png': 'image/png' };
const serve = (dir: string) => new Promise<string>(ok => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent((q.url ?? '/').split('?')[0]); let f = path.join(dir, p);
  if (fs.existsSync(path.join(f, 'index.html'))) f = path.join(f, 'index.html'); else if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); s.listen(0, () => ok(`http://localhost:${(s.address() as { port: number }).port}`)); });
const ids = fs.readdirSync(covers).map(f => f.replace('.jpg', ''));
const at = Date.parse(today + 'T15:00:00Z');
const list = (firstDaysAgo: number) => ids.map((id, i) => ({ id, published: new Date(at - (firstDaysAgo + i * 6) * 86_400_000 - 3_600_000).toISOString() }));

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const [A, S] = [await serve(app), await serve(site)]; const browser = await chromium.launch(); let bad = 0;
  const say = (ok: boolean, line: string) => { if (!ok) bad += 1; console.log(`${ok ? 'PASS' : 'FAIL'} ${line}`); };
  const context = async (o: { pro?: boolean; theme?: string; list?: unknown; noBoard?: boolean; member?: boolean; w?: number }) => {
    const ctx: BrowserContext = await browser.newContext({ viewport: { width: o.w ?? 390, height: 844 }, deviceScaleFactor: 2, colorScheme: (o.theme ?? 'dark') as 'dark' });
    await ctx.clock.setFixedTime(new Date(at));
    await ctx.addInitScript(([theme, m]) => { try { localStorage.setItem('hm:theme-mode', theme as string); localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 's', refresh_token: 's', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'sample@example.com' })); if (m) localStorage.setItem('hm_site_member', 'm1.abc.' + 'x'.repeat(43)); } catch { /* blocked page */ } }, [o.theme ?? 'dark', !!o.member] as const);
    const asked: string[] = [], outside: string[] = [];
    await ctx.route(u => u.hostname !== 'localhost', async r => {
      const u = new URL(r.request().url());
      if (u.hostname.endsWith('supabase.co')) {
        const fn = u.pathname.split('/').pop(); const body = (() => { try { return JSON.parse(r.request().postData() ?? '{}'); } catch { return {}; } })();
        let a = sampleAnswer(fn, body, !!o.pro) as Record<string, unknown>;
        // As the real function: six and `member` for a device with a token, number 1 alone for anyone else.
        if (fn === 'site-board') { const m = !!r.request().headers().authorization; a = { date: today, set_at: today + 'T12:31:00Z', before: true, member: m, rows: (m ? ['681', '274', '905', '338', '160', '729'] : ['681']).map((n, i) => ({ n, e: 98 - i })) }; }
        if (o.noBoard && fn === 'member_boards') a = [] as never;
        if (o.noBoard && fn === 'member_access') a = { ...a, boards_today: { allday: 'open', midday: 'open', evening: 'open' } };
        return r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(a ?? {}) });
      }
      if (u.pathname === '/v/latest.json') { asked.push(u.pathname); return r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(o.list ?? []) }); }
      if (u.pathname.startsWith('/v/')) return r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(path.join(covers, path.basename(u.pathname))) });
      outside.push(u.hostname); return r.fulfill({ contentType: 'text/html', body: '<body style="background:#000;color:#fff;font:16px sans-serif;display:grid;place-items:center;height:100vh;margin:0">player</body>' });
    });
    await ctx.route(/localhost:\d+\/v\//, r => { const p = new URL(r.request().url()).pathname; if (p.endsWith('.json')) { asked.push(p); return r.fulfill({ contentType: 'application/json', body: JSON.stringify(o.list ?? []) }); } return r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(path.join(covers, path.basename(p))) }); });
    const page = await ctx.newPage(); const errs: string[] = []; page.on('pageerror', e => errs.push(String(e).slice(0, 140)));
    return { ctx, page, asked, outside, errs };
  };
  const toEnd = async (page: import('playwright').Page) => { for (let i = 0; i < 12; i++) { await page.mouse.move(195, 420); await page.mouse.wheel(0, 700); await page.waitForTimeout(120); } };
  const shot = (page: import('playwright').Page, n: string) => page.screenshot({ path: path.join(out, n + '.png') });
  const run = async (name: string, url: string, o: Parameters<typeof context>[0], words: string[], not: string[] = [], tap = false) => {
    const c = await context(o); await c.page.goto(url, { waitUntil: 'load' }); await c.page.waitForTimeout(2000); await toEnd(c.page); await c.page.waitForTimeout(500);
    const first = c.page.locator('text=' + (words[0] ?? 'zzz')).first(); if (words[0]) await first.scrollIntoViewIfNeeded().catch(() => undefined);
    const text = await c.page.innerText('body');
    say(words.every(w => text.includes(w)) && not.every(w => !text.includes(w)) && !c.errs.length, `${name}: words${c.errs.length ? ' ' + c.errs[0] : ''}${words.filter(w => !text.includes(w)).map(w => ` missing "${w}"`).join('')}${not.filter(w => text.includes(w)).map(w => ` has "${w}"`).join('')}`);
    say(c.outside.length === 0, `${name}: nothing asked of another company (${c.outside.join(',') || 'none'}); our list asked ${c.asked.length}x`);
    await shot(c.page, name);
    if (tap) {
      await c.page.getByRole('button', { name: /^Play the video/ }).first().click(); await c.page.waitForTimeout(600);
      say(c.outside.length > 0 && c.outside.every(h => h === 'www.youtube-nocookie.com'), `${name}: after the tap, only ${[...new Set(c.outside)].join(',')}`); await shot(c.page, name + '_tapped');
    }
    await c.ctx.close(); return c.asked.length;
  };
  const N = 'Watch', SUB = 'Subscribe on YouTube', day = (n: number) => new Date(at - n * 86_400_000 - 3_600_000).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
  await run('p2_home_free_latest', A + '/home', { list: list(3) }, ['Watch the latest board.', `Posted ${day(3)}.`, SUB], [], true);
  await run('p2_home_free_today_light', A + '/home', { list: list(0), theme: 'light' }, ["Watch today's board.", SUB]);
  await run('p2_home_free_stale', A + '/home', { list: list(15) }, [], [N + ' ', SUB]);
  await run('p2_home_free_empty_list', A + '/home', { list: [] }, [], [N + ' ', SUB]);
  await run('p2_home_pro', A + '/home', { list: list(3), pro: true }, [], ['Watch the latest', SUB]);
  await run('p3_home_free_no_board', A + '/home', { list: list(1), noBoard: true }, ['While you wait: the last board on video.', SUB], ['Watch the latest']);
  await run('p3_home_pro_no_board', A + '/home', { list: list(1), noBoard: true, pro: true }, ['While you wait: the last board on video.', SUB]);
  await run('p4_learn_old_list', A + '/learn', { list: list(15) }, ['Videos', 'See all on YouTube'], [], true);
  await run('p4_learn_empty_list', A + '/learn', { list: [] }, [], ['See all on YouTube']);
  await run('s2_account_free', A + '/my-account', {}, ['FOLLOW HITMASTER', '@HitmasterZK', 'HitMasterapp', 'Free group'], ['Pro room']);
  await run('s2_account_pro_light', A + '/my-account', { pro: true, theme: 'light' }, ['FOLLOW HITMASTER', 'Pro room']);
  await run('s2_record', A + '/track-record', {}, ['Receipts are posted on']);
  for (const p of ['/results', '/check', '/numbers', '/slates']) await run('none' + p.replace('/', '_'), A + p, { list: list(1) }, [], [SUB, 'HITMASTER ELSEWHERE']);
  const v = await run('p1_site_visitor', S + '/', { list: list(1) }, [], ['Watch the latest board.']); say(v === 0, 'site visitor: the list is never asked for');
  await run('p1_site_member_home', S + '/', { list: list(1), member: true }, ['Watch the latest board.', `Posted ${day(1)}. Under a minute.`, SUB], [], true);
  await run('p1_site_member_stale', S + '/', { list: list(15), member: true }, [], ['Watch the latest board.']);
  await run('s3_site_about', S + '/about/', {}, ['HitMaster elsewhere', 'Instagram']);
  await browser.close(); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
})();
