/**
 * P4 and P5 check, with pictures. SAMPLE rows only: no sign-in, no server, nothing leaves this machine.
 *   npx tsx scripts/p5-shots.ts <built member app> <out>
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { chromium } from 'playwright';
import { sampleAnswer, today } from './member-sample';

const [app, out] = process.argv.slice(2);
if (!out) { console.error('usage: p5-shots.ts <app> <out>'); process.exit(1); }
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.webp': 'image/webp', '.png': 'image/png' };
const serve = (dir: string) => new Promise<string>(ok => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent((q.url ?? '/').split('?')[0]); let f = path.join(dir, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html');
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); s.listen(0, () => ok(`http://localhost:${(s.address() as { port: number }).port}`)); });
const back = (n: number) => new Date(Date.parse(today + 'T00:00:00Z') - n * 86_400_000).toISOString().slice(0, 10);
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

(async () => {
  fs.mkdirSync(out, { recursive: true }); const A = await serve(app), browser = await chromium.launch(); let bad = 0;
  const say = (ok: boolean, line: string) => { if (!ok) bad += 1; console.log(`${ok ? 'PASS' : 'FAIL'} ${line}`); };
  const open = async (o: { phone?: boolean; visits?: object; pro?: boolean; noState?: boolean; count?: number }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: 'dark', ...(o.phone ? { userAgent: IPHONE } : {}) });
    await ctx.clock.install({ time: new Date(today + 'T15:00:00Z') }); // starts at 10 AM Eastern and keeps running: a frozen clock stalls the fade between screens
    await ctx.addInitScript(([v, signedIn]) => { try {
      if (signedIn) localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 's', refresh_token: 's', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: 'sample', email: 'sample@example.com' }));
      if (v && !localStorage.getItem('hm:visits:sample')) localStorage.setItem('hm:visits:sample', v as string); } catch { /* */ } }, [o.visits ? JSON.stringify(o.visits) : null, !o.noState] as const);
    const counted: string[] = [], bodies: string[] = []; let state: string | null = o.noState ? null : 'FL';
    await ctx.route(u => u.hostname !== 'localhost', async r => {
      const q = r.request(), u = new URL(q.url()), fn = u.pathname.split('/').pop()!;
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (!u.hostname.endsWith('supabase.co')) return r.fulfill({ contentType: 'application/json', headers: cors, body: '[]' });
      const body = (() => { try { return JSON.parse(q.postData() ?? '{}'); } catch { return {}; } })();
      if (fn === 'member_count') { counted.push(body.p_name); bodies.push(q.postData() ?? ''); return r.fulfill({ status: o.count ?? 204, headers: cors, body: '' }); }
      if (fn === 'profiles') { if (q.method() === 'PATCH') { state = body.home_stream; return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify([{ home_stream: state }]) }); } return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify([{ home_stream: state }]) }); }
      return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify(sampleAnswer(fn, body, !!o.pro) ?? {}) });
    });
    const page = await ctx.newPage(); const errs: string[] = []; page.on('pageerror', e => errs.push(String(e).slice(0, 140)));
    return { ctx, page, counted, bodies, errs };
  };
  type C = Awaited<ReturnType<typeof open>>;
  const at = async (c: C, p: string) => { await c.page.goto(A + p, { waitUntil: 'load' }); await c.page.waitForTimeout(2200); };
  const has = async (c: C, t: string) => (await c.page.innerText('body')).includes(t);
  const seen = async (c: C, t: string) => { const b = await c.page.getByText(t).first().boundingBox(); if (!b) return false; return c.page.evaluate(([x, y, w]) => !!document.elementFromPoint(x as number, y as number)?.textContent?.includes(w as string), [b.x + b.width / 2, b.y + b.height / 2, t] as const); };
  const shot = (c: C, n: string) => c.page.screenshot({ path: path.join(out, n + '.png') });
  const FIRST = "We grade these after tonight's draws.", ADD = 'Add HitMaster to your home screen';
  const v = (prev: string, days: number, more = {}) => ({ day: prev, prev: null, days, mornings: days, morning: true, homeLineGone: false, ...more });

  let c = await open({ phone: true, noState: true });
  const made = ['{"alg":"none"}', JSON.stringify({ sub: 'sample', email: 'sample@example.com', exp: Date.parse(today + 'T23:00:00Z') / 1000 })].map(t => Buffer.from(t).toString('base64url')).join('.') + '.x'; // made up: shaped like a session, signed by nobody
  await at(c, `/auth-callback#access_token=${made}&refresh_token=s&expires_in=3600&token_type=bearer`);
  say(new URL(c.page.url()).pathname === '/my-account', `first sign-in lands on the state picker (${new URL(c.page.url()).pathname})`); await shot(c, 'p5_1_pick_state');
  const save = c.page.getByRole('button', { name: 'Save my state' });
  await c.page.getByRole('radio', { name: 'Florida' }).click(); await c.page.waitForTimeout(200); await save.click({ timeout: 4000 }).catch(e => console.log('  save button: ' + String(e).slice(0, 120))); await c.page.waitForTimeout(2500);
  say(new URL(c.page.url()).pathname === '/home', `then Home (${new URL(c.page.url()).pathname})`); say(c.counted.includes('state_picked'), 'state_picked counted once the server took it');
  say(await has(c, FIRST), 'first day: the grading line is under the board'); say(!(await has(c, ADD)), 'first day: no home-screen line'); say(!(await has(c, 'Since you were last here')), 'first day: no since line');
  await c.page.getByText(FIRST).scrollIntoViewIfNeeded().catch(() => undefined); await c.page.waitForTimeout(400); say(await seen(c, FIRST), 'and it is what the eye sees: nothing lies over it'); await shot(c, 'p5_1_home_first'); say(!c.errs.length, `no page error ${c.errs[0] ?? ''}`); await c.ctx.close();

  c = await open({ phone: true, visits: v(back(2), 1) }); await at(c, '/home');
  say(await has(c, ADD), 'second day on a phone: the home-screen line'); say(/Since you were last here: (\d+ boards|1 board) graded\./.test(await c.page.innerText('body')), 'second day: the since line'); say(!(await has(c, FIRST)), 'second day: no first-day line'); await shot(c, 'p5_2_home_second');
  const x = await c.page.getByRole('button', { name: 'Dismiss' }).boundingBox(); say(!!x && x.width >= 44 && x.height >= 44, `dismiss is ${x?.width}x${x?.height}`);
  await c.page.getByRole('button', { name: 'Dismiss' }).click(); await c.page.waitForTimeout(400); say(!(await has(c, ADD)), 'dismissed'); await at(c, '/home'); say(!(await has(c, ADD)), 'still gone after a reload');
  await at(c, '/my-account'); say(await has(c, 'Mornings: 2'), 'Account: Mornings: 2'); await shot(c, 'p5_4_account'); say(c.counted.filter(n => n === 'block_open.account').length === 1, 'opening Account counts its block once');
  await c.ctx.close();

  c = await open({ visits: v(back(2), 1) }); await at(c, '/home'); say(!(await has(c, ADD)), 'not a phone: no home-screen line');
  await c.page.getByRole('button', { name: /See Pro/ }).first().click(); await c.page.waitForTimeout(400); say(c.counted.filter(n => n === 'block_open.pill').length === 1, 'plan pill counts one open');
  await c.page.evaluate(() => { window.open = () => null; }); await c.page.getByRole('button', { name: 'Go Pro on Facebook' }).first().click().catch(() => c.page.getByText('Go Pro on Facebook').first().click()); await c.page.waitForTimeout(300);
  say(c.counted.includes('door_facebook.pill'), 'the Facebook button counts one tap'); say(c.bodies.every(b => /^\{"p_name":"[a-z_.]+"\}$/.test(b)), 'every count carries a name and nothing else'); console.log('  counted: ' + c.counted.join(', ')); await c.ctx.close();

  c = await open({ count: 404 }); await at(c, '/home'); await c.page.getByRole('button', { name: /See Pro/ }).first().click(); await c.page.waitForTimeout(300);
  await c.page.evaluate(() => { window.open = () => null; }); await c.page.getByText('Go Pro on Facebook').first().click(); await c.page.waitForTimeout(300); say(c.counted.length === 1 && !c.errs.length, `counter not applied: one call, then silence, no error (${c.counted.length})`); await c.ctx.close();
  await browser.close(); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
})();
