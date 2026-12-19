/**
 * GIFT-PRO-1: the card and the list on the console's SAMPLE build, and the claim screen on a built member app, at 390 and 820. Every answer is made up here.
 *   npx tsx console/build.ts --sample && npx tsx scripts/gift-shots.ts <out-dir> <member build dir>        WK=1 runs Safari's engine (checks only, no pictures)
 */
import http from 'http';
import { chromium, webkit, type Page } from 'playwright';
import { existsSync, mkdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
const [out, app] = process.argv.slice(2); if (!out || !app) { console.error('usage: gift-shots.ts <out-dir> <member build dir>'); process.exit(1); }
const dist = join(__dirname, '..', 'console', 'dist'), WK = !!process.env.WK;
const types: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json' };
const T = 'Sample_-'.repeat(5) + 'abc', NOW = '2026-12-19T17:00:00Z';
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent((q.url ?? '/').split('?')[0]); let f = join(app, u);
  if (!existsSync(f) || statSync(f).isDirectory()) f = existsSync(join(app, u + '.html')) ? join(app, u + '.html') : join(app, 'index.html');
  r.setHeader('Content-Type', types[f.split('.').pop()!] ?? 'application/octet-stream'); r.end(readFileSync(f));
});
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const size = (p: Page, sel: string) => p.evaluate(s => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll<HTMLElement>(s)].filter(x => x.offsetParent && x.getBoundingClientRect().height < 43.5).map(x => x.textContent) }), sel);
let bad = 0; const say = (ok: boolean, what: string) => { if (!ok) bad++; console.log(`${ok ? 'ok    ' : 'BROKEN'} ${what}`); };
(async () => {
  mkdirSync(out, { recursive: true }); await new Promise<void>(r => srv.listen(0, r)); const base = `http://localhost:${(srv.address() as { port: number }).port}`;
  const b = await (WK ? webkit : chromium).launch(), shot = async (p: Page, name: string, clip?: object) => { if (!WK) await p.screenshot({ path: join(out, name + '.png'), fullPage: !!clip, ...(clip ? { clip: clip as never } : {}) }); };
  const still = (p: Page, on: boolean) => p.evaluate(x => { document.querySelectorAll<HTMLElement>('body *').forEach(e => { if (getComputedStyle(e).position === 'fixed' || e.dataset.bar) { e.dataset.bar = '1'; e.style.visibility = x ? 'hidden' : ''; } }); }, on);   // a long picture without the tab bar across it
  for (const [w, height] of [[390, 844], [820, 1180]] as const) {
    const ctx = await b.newContext({ viewport: { width: w, height }, deviceScaleFactor: 2, hasTouch: true }); await ctx.clock.setFixedTime(new Date(NOW));
    const p = await ctx.newPage(); p.on('pageerror', e => say(false, 'page error: ' + e.message));
    await p.route('**/*', r => { const u = new URL(r.request().url()), f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1); if (u.host !== 'console.test') return r.abort();
      try { return r.fulfill({ body: readFileSync(join(dist, f)), contentType: types[f.split('.').pop()!] ?? 'text/plain' }); } catch { return r.fulfill({ status: 404, body: '' }); } });
    await p.goto('http://console.test/'); await p.locator('nav.areas button', { hasText: 'Members' }).tap();
    const card = p.locator('.gift').first(); await card.locator('summary').tap(); await p.getByText('Gifts you made').waitFor();
    const clip = async () => { const a = (await card.boundingBox())!, y = await p.evaluate(() => scrollY); return { x: 0, y: Math.max(0, a.y + y - 12), width: w, height: a.height + 24 }; };
    for (const s of ['Waiting', 'Claimed by', 'Expired', 'Cancelled', 'Days wait behind their Facebook Pro', 'Pro days end']) say(await card.getByText(s).count() > 0, `${w} list shows "${s}"`);
    await still(p, true); await shot(p, `list_${w}`, await clip()); await still(p, false);
    await p.getByRole('button', { name: 'Make gift link' }).tap(); say(await p.getByText('Choose how long first.').isVisible(), `${w} no length, no link`);
    await p.getByRole('button', { name: '30 days', exact: true }).tap(); await card.locator('input[type=email]').fill('friend@example.com'); await card.locator('input[type=text]').fill('Sample: a thank you');
    const before = await card.locator('tbody tr').count(); await p.getByRole('button', { name: 'Make gift link' }).tap(); await p.getByText('Your 30-day link is ready.').waitFor(); await p.waitForTimeout(200);
    say(await card.locator('tbody tr').count() === before + 1, `${w} the new gift is in the list`); say(await p.getByRole('button', { name: 'Send it to them' }).isVisible(), `${w} "Send it to them" stands beside Copy link, and nothing was sent by making it`);
    await still(p, true); await shot(p, `card_${w}`, await clip()); await still(p, false);
    await p.getByRole('button', { name: 'Send it to them' }).tap(); say(await p.getByText(/Not sent: The email is off/).isVisible(), `${w} the send is refused while the switch is off`);
    const z = await size(p, '.gift button, .gift input, .gift summary'); say(z.over <= 0 && !z.small.length, `${w} card: sideways ${z.over}, under 44 px ${z.small.join(', ') || 'none'}`);
    await card.getByRole('button', { name: 'Cancel link' }).first().tap(); await card.getByRole('button', { name: 'Cancel link' }).last().tap(); await p.getByText('Link cancelled.').waitFor(); say(true, `${w} cancel asks, then cancels`);
    await card.getByRole('button', { name: 'End early' }).first().tap(); say(await p.getByText('End this gift now?', { exact: false }).isVisible(), `${w} end early asks first`); await card.getByRole('button', { name: 'End early' }).last().tap(); await p.getByText('Gift ended.').waitFor(); say(true, `${w} end early ends`);
    await ctx.close();

    const exp = Math.floor(Date.parse(NOW) / 1000) + 3600, jwt = `${b64({ alg: 'x' })}.${b64({ sub: '00000000-0000-0000-0000-000000000009', exp })}.s`;
    const ses = JSON.stringify({ access_token: jwt, refresh_token: 'r', expires_at: exp, user_id: '00000000-0000-0000-0000-000000000009', email: 'you@example.com' });
    const cases: [string, unknown, string[]][] = [
      ['claimed', { state: 'on', days: 30, ends: '2027-01-18T17:00:00Z', added: false }, ['You have Pro for 30 days.', 'Ends ']], ['added', { state: 'on', days: 7, ends: '2027-01-02T17:00:00Z', added: true }, ['7 days of Pro are added.', 'Your Pro now ends ']],
      ['waits', { state: 'waits', days: 60 }, ['Your gift is saved.', '60 days of Pro start when your current Pro ends.']], ['other', { state: 'other' }, ['This gift is for a different email.', 'Sign in with another address']], ['used', { state: 'used' }, ['This gift has already been used.']],
      ['expired', { state: 'expired' }, ['This gift link has expired.', 'Ask the person who sent it for a new one.']], ['cancelled', { state: 'cancelled' }, ['This gift link was cancelled.', 'Ask the person who sent it for a new one.']], ['bad', { state: 'bad' }, ['Open this gift link again on this device to claim it.']], ['failed', null, ['We could not open your gift. Nothing was used up.', 'Try again']]];
    for (const [name, ans, want] of [...cases, ['signed-out', null, ['']] as [string, unknown, string[]]]) {
      const c = await b.newContext({ viewport: { width: w, height }, deviceScaleFactor: 2, hasTouch: true }); await c.clock.setFixedTime(new Date(NOW));
      if (name !== 'signed-out') await c.addInitScript(([k, v]) => { localStorage.setItem(k, v); }, ['hm:member-session', ses]);
      const q = await c.newPage(), asked: string[] = [], leaks: string[] = []; q.on('pageerror', e => say(false, `${name} page error: ${e.message}`));
      q.on('request', r => { if (r.url().includes(T) || Object.values(r.headers()).join().includes(T)) leaks.push(r.url().split('#')[0]); });
      await q.route(u => u.hostname !== 'localhost', r => {
        const u = r.request().url(), H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }; if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
        if (u.endsWith('/rpc/member_gift_claim')) { asked.push(r.request().postData() ?? ''); return r.fulfill({ status: ans ? 200 : 503, headers: H, contentType: 'application/json', body: JSON.stringify(ans ?? {}) }); }
        return r.fulfill({ status: 200, headers: H, contentType: 'application/json', body: /\/rpc\//.test(u) ? 'null' : '[]' });
      });
      await q.goto(`${base}/gift?src=email&m=G1#g=${T}`);
      if (name === 'signed-out') {
        await q.waitForURL(/\/sign-in/); await q.waitForTimeout(1500); const kept = await q.evaluate(() => localStorage.getItem('hm:gift') ?? '');
        say(kept.includes(T) && !q.url().includes(T) && !asked.length && !leaks.length, `${w} signed out: sign-in first, the gift is kept, the address and every request are clean`); await c.close(); continue;
      }
      try { await q.getByText(want[0], { exact: false }).first().waitFor({ timeout: 15000 }); } catch { say(false, `${w} ${name}: not shown; page says ${(await q.locator('body').innerText()).slice(0, 200)}`); await c.close(); continue; }
      const text = await q.locator('body').innerText(), s = await size(q, '[role=button],[role=link]'), kept = await q.evaluate(() => !!localStorage.getItem('hm:gift'));
      say(want.every(x => text.includes(x)) && !q.url().includes('#') && !leaks.length && asked.length === 1 && asked[0].includes(T) && kept === (name === 'other' || name === 'failed') && s.over <= 0, `${w} ${name}: asked once (${asked.length}), address ${q.url().replace(base, '')}, kept ${kept}, sideways ${s.over}, leaks ${leaks.length}`);
      if (['claimed', 'waits', 'other'].includes(name)) await shot(q, `claim_${name}_${w}`);
      await c.close();
    }
  }
  await b.close(); srv.close(); console.log(bad ? `${bad} BROKEN` : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
