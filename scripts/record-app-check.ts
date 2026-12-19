/**
 * JOIN-PROOF-1 C — the two stamps and the state switch of the signed-in track record, on a built copy with made-up answers.
 *   [SHOT_WHERE_PLAY=1] npx tsx scripts/record-app-check.ts <build dir> [picture dir]
 * Run it twice: with SHOT_WHERE_PLAY=1 the where-to-play link is set (an invented address), without it the link is not set.
 */
import fs from 'fs'; import path from 'path'; import { chromium, webkit } from 'playwright'; import { sampleAnswer } from './member-sample';
const dir = process.argv[2], pics = process.argv[3], set = !!process.env.SHOT_WHERE_PLAY; let bad = 0;
const ok = (n: string, v: boolean, x: unknown = '') => { if (!v) bad++; console.log(`${v ? 'ok    ' : 'BROKEN'} ${n}${x === '' ? '' : `: ${String(x)}`}`); };
const T: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'), ID = '00000000-0000-4000-8000-000000000001', token = `${b64({ alg: 'x' })}.${b64({ sub: ID, exp: 4e9, email: 'a@example.com' })}.x`;
(async () => { for (const [eng, e] of [['Chrome', chromium], ['Safari', webkit]] as const) { const b = await e.launch();
  for (const [pro, home, scheme] of [[true, 'FL', 'dark'], [false, 'FL', 'light'], [true, null, 'dark']] as const) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, colorScheme: scheme, deviceScaleFactor: 2 }), p = await c.newPage(); let errs = 0; p.on('pageerror', () => { errs++; }); let out = '';
    await c.addInitScript(([t, id]) => { localStorage.setItem('hm:member-session', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: 4e9, user_id: id, email: 'a@example.com' })); window.open = ((u: string) => { (window as never as { went: string }).went = String(u); return null; }) as never; }, [token, ID]);
    await c.route('**/*', r => { const q = r.request(), u = new URL(q.url()), H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
      if (u.hostname === 'play.example.com') { out = u.href; return r.abort(); }
      if (u.hostname === 'sample.supabase.co') { if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H }); let body = {}; try { body = JSON.parse(q.postData() ?? '{}'); } catch { /* none */ }
        if (u.pathname.includes('/profiles')) return r.fulfill({ contentType: 'application/json', headers: H, body: JSON.stringify([{ home_stream: home }]) });
        return r.fulfill({ contentType: 'application/json', headers: H, body: JSON.stringify(sampleAnswer(u.pathname.split('/').pop()!, body, pro)) }); }
      if (u.hostname !== 'app.test') return r.abort(); let f = path.join(dir, decodeURIComponent(u.pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html'); return r.fulfill({ body: fs.readFileSync(f), contentType: T[path.extname(f)] ?? 'application/octet-stream' }); });
    const who = `${eng}, ${pro ? 'Pro' : 'Free'}${home ? '' : ', no state'}`, all = p.getByTestId('stamp-all'), blue = p.getByTestId('stamp-state'), text = () => p.evaluate(() => document.body.innerText);
    await p.goto('https://app.test/track-record'); await p.getByTestId('record-all').waitFor({ timeout: 20000 }); await p.waitForTimeout(800);
    ok(`${who}: yellow stamp ${set ? 'stands' : 'is away'} in all states`, await all.isVisible() === set); ok(`${who}: no blue stamp there`, !(await blue.isVisible()));
    ok(`${who}: the link itself is never printed`, !/example\.com/.test(await text())); ok(`${who}: no sideways scroll`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (pics && eng === 'Chrome' && home) await p.screenshot({ path: path.join(pics, `app_${pro ? 'pro' : 'free'}_all.png`) });
    if (set && pro) ok(`${who}: the paid-link line under the stamp is whole on the screen`, await p.getByTestId('stamp-note').evaluate(x => { const q = x.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth && x.scrollWidth <= x.clientWidth + 1 && /may be paid/.test(x.textContent ?? ''); }));
    if (set) { await all.tap(); await p.waitForTimeout(900); const went = out || await p.evaluate(() => (window as never as { went?: string }).went ?? '');
      if (pro) ok(`${who}: opens the link`, /play\.example\.com/.test(went), went); else { ok(`${who}: opens the Pro offer, not the link`, !went && /Get Pro|7 days of Pro/i.test(await text())); await p.getByRole('button', { name: 'Close' }).first().tap(); await p.waitForTimeout(400); } }
    await p.getByTestId('record-mine').tap(); await p.waitForTimeout(900);
    if (!home) ok(`${who}: goes to Profile to choose a state`, /my-account/.test(p.url()), p.url());
    else { ok(`${who}: state mode has the blue stamp and not the yellow`, await blue.isVisible() && !(await all.isVisible())); const drew = (await text()).match(/Drew \d{3} in [A-Z,]+/g) ?? []; ok(`${who}: only Florida's matches`, drew.length > 0 && drew.every(x => / FL$/.test(x)), drew.length); ok(`${who}: no count in state mode`, !/\d+ match|\bMATCHES\b/.test(await text())); if (pics && eng === 'Chrome') await p.screenshot({ path: path.join(pics, `app_${pro ? 'pro' : 'free'}_state.png`) }); }
    ok(`${who}: no page error`, errs === 0); await c.close(); } await b.close(); }
  console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0); })();
