/**
 * BUG-194: a member's state, saved for the first time and changed, in both engines, on a built copy with made-up answers (see tap-check.ts).
 *   npx tsx scripts/state-check.ts <build dir> [picture dir]
 */
import fs from 'fs'; import path from 'path'; import { chromium, webkit } from 'playwright'; import { sampleAnswer } from './member-sample';
const dir = process.argv[2], pics = process.argv[3]; let bad = 0; const ok = (n: string, v: boolean, x = '') => { if (!v) bad++; console.log(`${v ? 'ok    ' : 'BROKEN'} ${n}${x ? ': ' + x : ''}`); };
const T: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'); const ID = '00000000-0000-4000-8000-000000000001'; const token = `${b64({ alg: 'x' })}.${b64({ sub: ID, exp: 4e9, email: 'a@example.com' })}.x`;
(async () => { for (const [eng, e] of [['Chrome', chromium], ['Safari', webkit]] as const) { const b = await e.launch();
  for (const start of [null, 'FL'] as const) {
    let state: string | null = start; let down = false, reads = 0; const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true }); const p = await c.newPage(); let errs = 0; p.on('pageerror', () => { errs++; });
    await c.addInitScript(([t, id]) => localStorage.setItem('hm:member-session', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: 4e9, user_id: id, email: 'a@example.com' })), [token, ID]);
    await c.route('**/*', r => { const q = r.request(), u = new URL(q.url()), H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
      if (u.hostname === 'sample.supabase.co') { if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H }); let body: Record<string, string> = {}; try { body = JSON.parse(q.postData() ?? '{}'); } catch { /* */ }
        if (u.pathname.includes('/profiles')) { if (q.method() !== 'GET') { if (down) return r.fulfill({ status: 500, headers: H, body: '{}' }); state = body.home_stream; } else reads++; return r.fulfill({ contentType: 'application/json', headers: H, body: JSON.stringify([{ home_stream: state }]) }); }
        return r.fulfill({ contentType: 'application/json', headers: H, body: JSON.stringify(sampleAnswer(u.pathname.split('/').pop()!, body, false)) }); }
      if (u.hostname !== 'app.test') return r.abort(); let f = path.join(dir, decodeURIComponent(u.pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html'); return r.fulfill({ body: fs.readFileSync(f), contentType: T[path.extname(f)] ?? 'application/octet-stream' }); });
    const who = `${eng}, ${start ? 'has a state' : 'new member'}`; const text = () => p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')); const snap = (n: string) => (pics ? p.screenshot({ path: path.join(pics, `${eng}_${start ?? 'new'}_${n}.png`) }) : null);
    await p.goto('https://app.test/home'); await p.waitForTimeout(3500); await p.getByText('Results', { exact: true }).last().tap(); await p.waitForTimeout(2500); await p.getByText('Profile', { exact: true }).last().tap(); await p.waitForTimeout(2500); await snap('1_profile');
    if (start) { await p.getByRole('button', { name: 'Change', exact: true }).tap(); await p.waitForTimeout(500); await snap('2_change'); }
    const save = p.getByRole('button', { name: 'Save my state', exact: true });
    const box = await save.boundingBox(); ok(`${who}: Save is in sight without scrolling`, !!box && box.y > 0 && box.y + box.height < 800); console.log(`       Save stands at y ${Math.round(box?.y ?? -1)} of 844; disabled ${await save.isDisabled().catch(() => '?')}; "${(await text()).slice(0, 90)}"`);
    await save.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await snap('3_save');
    const under = await save.evaluate(el => { const r = el.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!t && (el === t || el.contains(t)); }); ok(`${who}: nothing covers Save`, under);
    if (!start) { await save.tap({ force: true }); await p.waitForTimeout(600); ok(`${who}: Save with nothing chosen says what to do`, /Choose your state first/.test(await text())); await snap('4_nothing'); }
    await p.getByRole('radio', { name: 'Ohio' }).tap(); await p.waitForTimeout(300); await snap('5_chosen');
    down = true; await save.tap(); await p.waitForTimeout(900); const alert = p.getByRole('alert').first(); ok(`${who}: a save that fails says so where the thumb is`, await alert.isVisible().catch(() => false) && ((await alert.boundingBox())?.y ?? 9999) < 844 && ((await alert.boundingBox())?.y ?? -1) > 0); down = false; reads = 0;
    await save.tap(); await p.waitForTimeout(1500); const after = await text(); ok(`${who}: stored`, state === 'OH', String(state)); ok(`${who}: shown at once`, /Your state: Ohio/.test(after), after.slice(0, 80)); await snap('6_after');
    const y = await p.getByText(/Your state: Ohio/).first().boundingBox().catch(() => null); ok(`${who}: and in sight, not below the fold`, !!y && y.y > 0 && y.y < 800, String(Math.round(y?.y ?? -1)));
    ok(`${who}: the tabs already open (Home, Results) read it again by themselves`, reads >= 2, `${reads} reads`);
    for (const tab of ['Results', 'Home']) { await p.getByText(tab, { exact: true }).last().tap(); await p.waitForTimeout(3000); const seen = await p.evaluate(() => [...document.querySelectorAll('*')].some(el => { if (el.children.length || !/Ohio/.test(el.textContent ?? '')) return false; const r = el.getBoundingClientRect(), t = document.elementFromPoint(Math.min(389, Math.max(0, r.x + 4)), r.y + r.height / 2); return r.width > 0 && !!t && (t === el || t.contains(el) || el.contains(t)); })); if (tab === 'Results') ok(`${who}: Results shows it in sight`, seen); await snap('7_' + tab); }
    ok(`${who}: no page error`, errs === 0); await c.close(); } await b.close(); }
  console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0); })();
