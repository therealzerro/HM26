/** WEBAPP-UI-1 note 2: the My Numbers tab on sample rows, checked and pictured. npx tsx scripts/mynumbers-shots.ts <built-dir> <out-dir>   WK=1 = Safari's engine, no pictures. */
import fs from 'fs'; import path from 'path'; import { chromium, webkit } from 'playwright'; import { sampleAnswer } from './member-sample';
const [dir, out] = process.argv.slice(2); let bad = 0; const T: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'); const token = `${b64({ alg: 'x' })}.${b64({ sub: '00000000-0000-4000-8000-000000000001', exp: 4e9 })}.x`;
const ok = (name: string, yes: boolean, more = '') => { if (!yes) bad++; console.log(`${yes ? 'ok    ' : 'FAILS '} ${name}${more ? ': ' + more : ''}`); };
(async () => {
  const b = await (process.env.WK ? webkit : chromium).launch(); fs.mkdirSync(out, { recursive: true });
  for (const w of [360, 390, 430]) for (const pro of [false, true]) {
    const c = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2, isMobile: !process.env.WK, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1' });
    await c.addInitScript(t => { localStorage.setItem('hm:member-session', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: 4e9, user_id: '00000000-0000-4000-8000-000000000001', email: 'a@example.com' })); }, token);
    const p = await c.newPage(); let errs = 0; p.on('pageerror', () => { errs++; });
    await c.route('**/*', r => { const q = r.request(), u = new URL(q.url()), H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
      if (u.hostname === 'sample.supabase.co') { if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H }); let body = {}; try { body = JSON.parse(q.postData() ?? '{}'); } catch { /* */ }
        return r.fulfill({ contentType: 'application/json', headers: H, body: JSON.stringify(u.pathname.includes('/profiles') ? [{ home_stream: 'FL' }] : sampleAnswer(u.pathname.split('/').pop()!, body, pro)) }); }
      if (u.hostname !== 'app.test') return r.abort(); let f = path.join(dir, decodeURIComponent(u.pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html'); return r.fulfill({ body: fs.readFileSync(f), contentType: T[path.extname(f)] ?? 'application/octet-stream' }); });
    const name = `${w}_${pro ? 'pro' : 'free'}`; const shot = async (n: string) => { if (!process.env.WK) await p.screenshot({ path: path.join(out, `${n}_${name}.png`) }); };
    await p.goto('https://app.test/my-plays'); await p.getByText('PLAYING', { exact: true }).waitFor(); await p.waitForTimeout(1500);
    const text = await p.evaluate(() => document.body.innerText); const at = ['PLAYING', 'TRACKING', 'SAVED'].map(x => text.indexOf(x));
    ok(`${name} old link lands on the tab`, new URL(p.url()).pathname === '/numbers'); ok(`${name} order`, at[0] > 0 && at[0] < at[1] && at[1] < at[2], at.join());
    ok(`${name} meter`, pro ? /\d+ of 50 tracked\./.test(text) : /\d+ of 3 tracked\. Pro tracks 50\./.test(text), (/\d+ of \d+ tracked\.[^\n]*/.exec(text) ?? [''])[0]); ok(`${name} saved line`, text.includes('Saved on this phone.'));
    ok(`${name} one add button`, await p.getByLabel('Add a number', { exact: true }).count() === 1);
    const cut = await p.evaluate(() => { const bad: string[] = []; document.querySelectorAll('[role=tab],a[href]').forEach(e => e.querySelectorAll('*').forEach(x => { if (!x.children.length && (x as HTMLElement).scrollWidth > (x as HTMLElement).clientWidth + 1 && (x.textContent ?? '').trim()) bad.push(x.textContent!); })); return { bad, wide: document.documentElement.scrollWidth > window.innerWidth }; });
    ok(`${name} tab label whole, no sideways scroll`, !cut.bad.length && !cut.wide, cut.bad.join()); await shot('1_tab');
    await p.getByText('SAVED', { exact: true }).scrollIntoViewIfNeeded(); await shot('2_saved');
    await p.getByLabel('Add a number', { exact: true }).click(); await p.getByPlaceholder('3 digits').fill('904'); await p.waitForTimeout(400); await shot('3_add');
    await p.getByLabel('Save it', { exact: true }).click(); await p.waitForTimeout(900); const after = await p.evaluate(() => document.body.innerText); ok(`${name} save keeps it`, after.includes('Saved numbers') && after.includes('1 number'));
    await p.getByLabel('Add a number', { exact: true }).click(); await p.getByPlaceholder('3 digits').fill('904'); await p.getByLabel('I played it', { exact: true }).click(); await p.waitForTimeout(900); ok(`${name} play opens the play sheet with the number`, await p.locator('input').evaluateAll(x => x.some(i => (i as HTMLInputElement).value === '904'))); await shot('4_play');
    await p.reload(); await p.getByText('All plays', { exact: true }).click(); await p.waitForTimeout(900); ok(`${name} the whole log opens`, (await p.evaluate(() => document.body.innerText)).includes('Calendar')); await shot('5_all_plays'); ok(`${name} no page error`, errs === 0); await c.close();
  }
  await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
