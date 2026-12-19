/** MYNUM-MATCH-1 pictures (made-up numbers) and checks: npx tsx scripts/mynum-shots.ts <member build> <out>. WK=1 = Safari's engine, checks only. "before" = the same screen with the answer the server gives today. */
import fs from 'fs'; import path from 'path'; import { chromium, webkit } from 'playwright'; import { sampleAnswer } from './member-sample';
const [dir, out] = process.argv.slice(2); let bad = 0; const T: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'); const token = `${b64({ alg: 'x' })}.${b64({ sub: '00000000-0000-4000-8000-000000000001', exp: 4e9 })}.x`;
const ok = (name: string, yes: boolean, more = '') => { if (!yes) bad++; console.log(`${yes ? 'ok    ' : 'FAILS '} ${name}${more ? ': ' + more : ''}`); };
(async () => {
  const b = await (process.env.WK ? webkit : chromium).launch(); fs.mkdirSync(out, { recursive: true });
  for (const old of [true, false]) for (const w of [360, 390, 1280]) for (const pro of [false, true]) {
    if (old) process.env.SAMPLE_OLD_TRACK = '1'; else delete process.env.SAMPLE_OLD_TRACK;
    const c = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2, isMobile: !process.env.WK, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1' });
    await c.addInitScript(t => { localStorage.setItem('hm:member-session', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: 4e9, user_id: '00000000-0000-4000-8000-000000000001', email: 'a@example.com' })); }, token);
    const p = await c.newPage(); let errs = 0; p.on('pageerror', () => { errs++; });
    await c.route('**/*', r => { const q = r.request(), u = new URL(q.url()), H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
      if (u.hostname === 'sample.supabase.co') { if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H }); let body = {}; try { body = JSON.parse(q.postData() ?? '{}'); } catch { /* */ }
        return r.fulfill({ contentType: 'application/json', headers: H, body: JSON.stringify(u.pathname.includes('/profiles') ? [{ home_stream: 'FL' }] : sampleAnswer(u.pathname.split('/').pop()!, body, pro)) }); }
      if (u.hostname !== 'app.test') return r.abort(); let f = path.join(dir, decodeURIComponent(u.pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html'); return r.fulfill({ body: fs.readFileSync(f), contentType: T[path.extname(f)] ?? 'application/octet-stream' }); });
    const name = `${w}_${pro ? 'pro' : 'free'}_${old ? 'before' : 'after'}`; const shot = async (n: string) => { if (!process.env.WK && w === 390) await p.screenshot({ path: path.join(out, `${n}_${name}.png`) }); };
    await p.goto('https://app.test/numbers'); await p.getByText('TRACKING', { exact: true }).waitFor(); await p.waitForTimeout(1500);
    const tally = await p.getByTestId('tally-straight').count(), rows = p.getByTestId('tracked-match');
    await p.getByText('TRACKING', { exact: true }).evaluate(e => e.scrollIntoView({ block: 'start' })); await p.waitForTimeout(300); await shot('mynum');
    if (old) ok(`${name} no counts before the migration, and the screen stands`, tally === 0 && await rows.count() === 0);
    else {
      ok(`${name} two counts on each number`, tally === (pro ? 4 : 3) && await p.getByTestId('tally-box').count() === tally, String(tally));
      const said = await rows.allInnerTexts(); ok(`${name} a match says one type`, said.length > 0 && said.every(x => /Straight$|Box$/.test(x.trim()) && !/Straight[\s\S]*Box/.test(x)), said[0]?.replace(/\n/g, ' '));
      if (pro) { const n = await rows.count(); await p.getByText('Show all 7', { exact: true }).click(); ok(`${name} show all`, await rows.count() === n + 2); await shot('mynum_all'); }
      const edge = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth, cut: [...document.querySelectorAll('[data-testid=tracked-match] *,[data-testid^=tally] *')].filter(x => !x.children.length && x.scrollWidth > x.clientWidth + 1).length })); ok(`${name} one line a match`, (await rows.evaluateAll(e => e.map(x => x.getBoundingClientRect().height))).every(h => h < 44)); ok(`${name} nothing cut or sideways`, !edge.wide && !edge.cut, JSON.stringify(edge));
    }
    ok(`${name} no script error`, errs === 0);
    await p.goto('https://app.test/home'); await p.waitForTimeout(1800); const al = p.getByLabel('Your tracked numbers').first(); if (await al.count()) { await al.scrollIntoViewIfNeeded(); if (!old) await shot('home'); } ok(`${name} Home alert names the type`, /Straight|Box/.test(await al.innerText().catch(() => '')));
    await c.close();
  }
  await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
