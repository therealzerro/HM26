/** Pictures of the join host at 390, and its width check. Made-up answers; nothing is sent. npx tsx scripts/join-shots.ts <out-dir> */
import fs from 'fs';
import path from 'path';
process.env.JOIN_TURNSTILE_SITE_KEY = process.env.JOIN_LOGIN_TURNSTILE_SITE_KEY = 'sample000000000000000000';
import { chromium, type Page } from 'playwright';
import { buildJoin } from '../join/build';

const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const send = async (p: Page) => { await p.locator('#e').fill('sample.member@example.com'); await p.locator('form button[type=submit]').click(); await p.locator('[data-done]:visible').waitFor(); };
const SHOTS: [string, string, string, boolean, ((p: Page) => Promise<void>)?][] = [
  ['1_front', 'Front, offer closed', '/', false], ['2_front_week', 'Front, offer open', '/', true], ['3_front_done', 'After the list form', '/', true, send],
  ['4_login_week', 'Account, offer open', '/login/', true], ['5_login', 'Account, offer closed', '/login/', false], ['6_login_signin', 'Sign in', '/login/?mode=signin', false],
];
(async () => {
  const b = await chromium.launch(); let bad = 0; const done: { t: string; f: string }[] = [];
  for (const [name, title, at, proWeek, act] of SHOTS) {
    const r = buildJoin({ proWeek }); if (r.findings.length) throw new Error(JSON.stringify(r.findings));
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await p.route('**/*', q => { const u = new URL(q.request().url());
      if (u.hostname === 'challenges.cloudflare.com') return q.fulfill({ contentType: 'text/javascript', body: 'window.turnstile={render:function(b,o){setTimeout(function(){o.callback("t")},50);return 1},reset:function(){}};window.hmTs&&window.hmTs();' });
      if (q.request().method() === 'POST') return q.fulfill({ contentType: 'application/json', body: '{"ok":true}' });
      const f = u.pathname.slice(1).replace(/\/$/, '/index.html') || 'index.html', body = r.files[f] ?? (r.assets[f] ? fs.readFileSync(r.assets[f]) : null);
      return body === null ? q.fulfill({ status: 404, body: '' }) : q.fulfill({ body, contentType: f.endsWith('.html') ? 'text/html' : 'image/jpeg' }); });
    await p.goto('https://join.test' + at); if (act) await act(p);
    const m = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth, gold: [...document.querySelectorAll<HTMLElement>('a,button')].filter(e => e.offsetHeight && getComputedStyle(e).backgroundColor === 'rgb(251, 191, 36)').map(e => e.innerText), src: [...document.querySelectorAll('a[data-acc]')].map(a => a.getAttribute('href')) }));
    if (m.wide || m.gold.length > 1) bad++; console.log(m.wide || m.gold.length > 1 ? 'FAIL' : 'ok  ', name, JSON.stringify(m));
    const f = path.join(out, `${name}_390.png`); await p.screenshot({ path: f, fullPage: true }); done.push({ t: title, f }); await p.close();
  }
  const p = await b.newPage({ viewport: { width: done.length * 414 + 24, height: 900 } });
  await p.setContent(`<body style="margin:0;background:#fff;font:700 20px system-ui;display:flex;gap:24px;padding:24px;align-items:flex-start">${done.map(s => `<div style="width:390px"><div style="height:40px">${s.t}</div><img width="390" src="data:image/png;base64,${fs.readFileSync(s.f).toString('base64')}"></div>`).join('')}</body>`);
  await p.screenshot({ path: path.join(out, 'sheet_390.png'), fullPage: true }); await b.close(); process.exit(bad ? 1 : 0);
})();
