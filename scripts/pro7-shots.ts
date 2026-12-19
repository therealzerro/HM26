/** PRO7-1 pictures at 390 (made-up rows) and checks at 360, 390 and 1280: npx tsx scripts/pro7-shots.ts <member build> <out>. WK=1 = Safari's engine, checks only. Nothing is sent. */
import fs from 'fs'; import path from 'path';
process.env.JOIN_TURNSTILE_SITE_KEY = process.env.JOIN_LOGIN_TURNSTILE_SITE_KEY = 'sample000000000000000000'; process.env.SAMPLE_PRO_WEEK = 'pro7';
import { chromium, webkit, type Page } from 'playwright'; import { buildJoin } from '../join/build'; import { composeT1 } from '../lib/listMail'; import { sampleAnswer } from './member-sample';
const [dir, out] = process.argv.slice(2), WK = !!process.env.WK; fs.mkdirSync(out, { recursive: true }); let bad = 0;
const ok = (name: string, yes: boolean, more = '') => { if (!yes) bad++; console.log(`${yes ? 'ok    ' : 'FAILS '} ${name}${more ? ': ' + more : ''}`); };
const T: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.jpg': 'image/jpeg' };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'), UID = '00000000-0000-4000-8000-000000000001', token = `${b64({ alg: 'x' })}.${b64({ sub: UID, exp: 4e9 })}.x`;
const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
const fit = (p: Page) => p.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll<HTMLElement>('button,[role=button]')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5 && !e.classList.contains('l')).map(e => (e.textContent ?? '').slice(0, 30)) }));
(async () => {
  const b = await (WK ? webkit : chromium).launch();
  const ctx = (w: number) => b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2, ...(WK ? {} : { isMobile: w < 500 }), hasTouch: true });
  const shot = async (p: Page, n: string, full = false) => { if (!WK) await p.screenshot({ path: path.join(out, `${n}_390.png`), fullPage: full }); };
  for (const w of [360, 390, 1280]) {
    // the offer page
    const r = buildJoin({ index: true }); ok(`${w} join build clean`, !r.findings.length, JSON.stringify(r.findings));
    for (const on of [true, false]) {
      const c = await ctx(w), p = await c.newPage(), posts: string[] = [], asked: string[] = []; let errs = 0; p.on('pageerror', () => { errs++; });
      await c.route('**/*', q => { const u = new URL(q.request().url());
        if (u.hostname === 'challenges.cloudflare.com') return q.fulfill({ contentType: 'text/javascript', body: 'window.turnstile={render:function(b,o){setTimeout(function(){o.callback("t")},50);return 1},reset:function(){}};window.hmTs&&window.hmTs();' });
        if (u.pathname === '/offer') { asked.push(u.search); return q.fulfill({ contentType: 'application/json', body: JSON.stringify({ on }) }); }
        if (q.request().method() === 'POST') { posts.push(q.request().postData() ?? ''); return q.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
        const f = u.pathname.slice(1).replace(/\/$/, '/index.html') || 'index.html', body = r.files[f] ?? (r.assets[f] ? fs.readFileSync(r.assets[f]) : null);
        return body === null ? q.fulfill({ status: 404, body: '' }) : q.fulfill({ body, contentType: T[path.extname(f)] ?? 'text/html' }); });
      await p.goto('https://join.test/pro7/?src=ig'); await p.waitForTimeout(400); const h = await p.locator('h1').innerText(), z = await fit(p);
      ok(`${w} offer ${on ? 'on' : 'off'}: headline, visit with its link`, h === (on ? 'Pro free for 7 days' : 'This offer has ended') && asked.join() === '?src=ig', h); ok(`${w} offer ${on ? 'on' : 'off'}: fits`, z.wide <= 0 && !z.small.length, JSON.stringify(z));
      if (w === 390) await shot(p, on ? '1_offer' : '2_offer_ended', true);
      await p.locator('#e').fill('sample.member@example.com'); await p.locator('form button[type=submit]').click(); await p.locator('[data-done]:visible').waitFor(); const sent = JSON.parse(posts[0]);
      ok(`${w} offer ${on ? 'on' : 'off'}: the form carries ${on ? 'the offer' : 'no offer'}`, (sent.offer ?? null) === (on ? 'pro7' : null) && sent.src === 'ig' && !errs, JSON.stringify({ offer: sent.offer, src: sent.src, errs })); if (w === 390 && on) await shot(p, '3_check_your_email'); await c.close();
    }
    // the app
    const app = async (answer: unknown, url: string) => {
      const c = await ctx(w), calls: string[] = []; await c.addInitScript(([t, u]) => { localStorage.setItem('hm:member-session', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: 4e9, user_id: u, email: 'a@example.com' })); }, [token, UID]);
      await c.route('**/*', q => { const u = new URL(q.request().url());
        if (u.hostname.endsWith('supabase.co')) { if (q.request().method() === 'OPTIONS') return q.fulfill({ status: 204, headers: H }); let body = {}; try { body = JSON.parse(q.request().postData() ?? '{}'); } catch { /* */ } const fn = u.pathname.split('/').pop()!;
          if (fn === 'member_pro7_claim') { calls.push(q.request().postData() ?? ''); return q.fulfill({ status: answer ? 200 : 503, contentType: 'application/json', headers: H, body: JSON.stringify(answer ?? {}) }); }
          return q.fulfill({ contentType: 'application/json', headers: H, body: JSON.stringify(u.pathname.includes('/profiles') ? [{ home_stream: 'FL' }] : sampleAnswer(fn, body, true) ?? null) }); }
        if (u.hostname !== 'app.test') return q.abort(); let f = path.join(dir, decodeURIComponent(u.pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html'); return q.fulfill({ body: fs.readFileSync(f), contentType: T[path.extname(f)] ?? 'application/octet-stream' }); });
      const p = await c.newPage(); await p.goto('https://app.test' + url); return { c, p, calls };
    };
    const ends = new Date(Date.now() + 7 * 86_400_000).toISOString();
    for (const [n, a, want] of [['4_started', { state: 'started', ends }, 'Your 7 days of Pro have started.'], ['5_already_had', { state: 'used' }, "You've already had your 7 free days."], ['5b_already_pro', { state: 'pro' }, 'You already have Pro.'], ['5c_ended', { state: 'ended' }, 'This offer has ended.'], ['5d_failed', null, 'That did not go through.']] as [string, unknown, string][]) {
      const { c, p, calls } = await app(a, '/pro7?from=ig'); try { await p.getByText(want, { exact: false }).first().waitFor({ timeout: 15000 }); const z = await fit(p); ok(`${w} ${n}`, calls.length === 1 && calls[0].includes('"ig"') && z.wide <= 0, `${calls.length} question, sideways ${z.wide}, small ${z.small.join('|') || 'none'}`); if (w === 390) await shot(p, n); }
      catch { ok(`${w} ${n}`, false, (await p.locator('body').innerText()).slice(0, 200)); } await c.close();
    }
    const { c, p } = await app({ state: 'pro' }, '/home'); try {
      await p.getByText('Pro week: 3 days left', { exact: false }).first().waitFor({ timeout: 15000 }); await p.waitForTimeout(1200); const z = await fit(p); ok(`${w} Home line`, z.wide <= 0); if (w === 390) await shot(p, '6_home_line');
      await p.getByRole('button', { name: 'Keep Pro' }).first().click(); await p.waitForTimeout(900); const t = await p.locator('body').innerText(); ok(`${w} "Keep Pro" opens the Facebook steps`, /Facebook/i.test(t)); if (w === 390) await shot(p, '7_keep_pro');
    } catch { ok(`${w} Home line`, false, (await p.locator('body').innerText()).slice(0, 300)); } await c.close();
    // the email
    const m = composeT1('2026-12-25', '2026-12-26T20:05:00Z', [{ day: '2026-12-18', price: null, n: 2 }] as never, { unsubscribe: 'https://x.test/u', settings: 'https://x.test/s', go: (d: string) => `https://x.test/${d}` } as never, 'HitMaster, PO Box 1, Anytown FL 00000');
    if ('refusal' in m) { ok('T1', false, m.refusal); continue; } const mc = await ctx(w), mp = await mc.newPage(); await mc.route('**/*', q => q.abort()); await mp.setContent(m.mail.html); const z = await fit(mp); ok(`${w} T1 fits`, z.wide <= 0); if (w === 390) await shot(mp, '8_T1_email', true); await mc.close();
  }
  await b.close(); console.log(bad ? `${bad} FAIL` : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
