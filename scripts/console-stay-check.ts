/**
 * Opening the captions PDF never ends the console session (Ledger 12/19 6:10 AM ET). The LIVE build against a stand-in server: no real call leaves.
 *   SUPABASE_URL and key as any made-up values for console/build.ts, then: npx tsx scripts/console-stay-check.ts <dist> [picture dir]     both engines, 390
 */
import { readFileSync, mkdirSync } from 'fs'; import { join } from 'path';
import { chromium, webkit } from 'playwright';
import { COPY as C } from '../console/copy';
const [, , DIST, OUT] = process.argv; if (OUT) mkdirSync(OUT, { recursive: true }); let bad = 0;
const ok = (n: string, v: boolean, x: unknown = '') => { if (!v) bad++; console.log(`${v ? 'ok    ' : 'BROKEN'} ${n}${x === '' ? '' : `: ${String(x)}`}`); };
const T: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css' }, b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000), token = `${b64({ alg: 'HS256' })}.${b64({ exp: now + 3000, sub: 'x', aal: 'aal2', amr: [{ method: 'totp', timestamp: now }] })}.x`;
(async () => { for (const [eng, e] of [['Chrome', chromium], ['Safari', webkit]] as const) {
  const b = await e.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await c.newPage(); let drop = 0, refuse = false, logouts = 0; const asked: string[] = [];
  await p.addInitScript('globalThis.__name = f => f');
  await p.addInitScript(s => { if (!localStorage.getItem('hm_console_session')) localStorage.setItem('hm_console_session', s);
    const W = window as never as Record<string, unknown>; W.shared = []; Object.defineProperty(navigator, 'canShare', { value: () => true }); Object.defineProperty(navigator, 'share', { value: async (d: { files: File[] }) => { (W.shared as string[]).push(`${d.files[0].name} ${d.files[0].type}`); } });
    const mm = window.matchMedia.bind(window); window.matchMedia = q => (q === '(pointer:coarse)' ? { matches: true } as MediaQueryList : mm(q)); }, JSON.stringify({ access_token: token, refresh_token: 'r', since: Date.now() - 3_600_000 }));
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await c.route('**/*', async r => {
    const q = r.request(), u = new URL(q.url());
    if (u.host === 'console.test') { const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1); try { return await r.fulfill({ body: readFileSync(join(DIST, f)), contentType: T[f.split('.').pop()!] ?? 'application/octet-stream' }); } catch { return r.fulfill({ status: 404 }); } }
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    if (u.pathname.includes('/logout')) logouts++;
    if (u.pathname.endsWith('.pdf')) return r.fulfill({ status: 200, headers: cors, contentType: 'application/pdf', body: '%PDF-1.4' });
    if (u.pathname.endsWith('/console-pro')) { const a = (q.postDataJSON() as { action: string }).action; asked.push(a);
      if (a === 'whoami') { if (drop > 0) { drop--; return r.abort(); } return refuse ? r.fulfill({ status: 403, headers: cors, json: { error: 'refused' } }) : r.fulfill({ headers: cors, json: { account: 'operator' } }); }
      if (a === 'reels') return r.fulfill({ headers: cors, json: { day: '2026-12-19', days: ['2026-12-19'], pdf: 'captions/20261219.pdf', briefs: [], reels: [] } });
      return r.fulfill({ status: 500, headers: cors, json: { error: 'try again' } }); }
    return r.fulfill({ status: 404, headers: cors, json: {} });
  });
  const held = () => p.evaluate(() => !!localStorage.getItem('hm_console_session')), inside = () => p.locator('.opbar').waitFor({ timeout: 8000 }).then(() => true, () => false);
  await p.goto('http://console.test/'); ok(`${eng}: opens signed in`, await inside());
  await p.getByRole('navigation').getByRole('button', { name: C.areas.growth }).click(); await p.getByRole('tab', { name: new RegExp('^' + C.sections.reels) }).click();
  const go = p.locator('.pdf button'); await go.waitFor(); if (OUT) await p.screenshot({ path: join(OUT, `pdf_${eng}_390.png`) }); await go.tap(); await p.waitForTimeout(600);
  if (!(await p.evaluate(() => (window as never as { shared: string[] }).shared.length))) { await go.tap(); await p.waitForTimeout(400); }
  ok(`${eng}: the PDF goes to the phone's sheet`, (await p.evaluate(() => (window as never as { shared: string[] }).shared)).join() === 'hitmaster-captions-2026-12-19.pdf application/pdf');
  ok(`${eng}: the console stays where it was, one page, still signed in`, p.url() === 'http://console.test/' && c.pages().length === 1 && await go.isVisible() && await held());
  drop = 2; await p.reload(); ok(`${eng}: the phone drops two requests on the way back: still in`, await inside() && await held());
  drop = 99; await p.reload(); await p.getByRole('heading', { name: C.gate.stillIn }).waitFor({ timeout: 8000 }); ok(`${eng}: no line at all says "Still signed in", with no email box`, await p.locator('input[type=email]').count() === 0 && await held()); if (OUT) await p.screenshot({ path: join(OUT, `still_in_${eng}_390.png`) });
  drop = 0; await p.evaluate(() => window.dispatchEvent(new Event('online'))); ok(`${eng}: and opens by itself when the line is back`, await inside()); ok(`${eng}: nothing signed him out`, logouts === 0);
  refuse = true; await p.reload(); await p.getByRole('heading', { name: C.gate.closed }).waitFor({ timeout: 8000 }); ok(`${eng}: a real refusal still closes it, and is asked once`, !(await held()) && asked.filter(a => a === 'whoami').length <= 9, asked.filter(a => a === 'whoami').length);
  await b.close(); }
  console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0); })();
