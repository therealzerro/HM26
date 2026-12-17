/** GA-1: Home's first number and the sign-in page, switch off against on, on a slowed phone (processor 4x slower, 80 ms a request). Sample rows; Google's file is served here.
 *  npx tsx scripts/ga-speed.ts <gtag.js> <build-off> <build-on> [runs] */
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';
import { SEARCH_SITE_HOST } from '../constants/searchSite';
import { sampleAnswer } from './member-sample';
const APP_H = `app.${SEARCH_SITE_HOST}`;
const [gtag, off, on, runsArg] = process.argv.slice(2), runs = Number(runsArg ?? 9);
const T: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
(async () => {
  const b = await chromium.launch(); const got: Record<string, number[]> = {};
  for (let i = 0; i < runs; i++) for (const [label, dir] of i % 2 ? [['on', on], ['off', off]] : [['off', off], ['on', on]]) for (const page of ['/home', '/sign-in']) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); const cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    if (page === '/home') await c.addInitScript(() => localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'r', expires_at: 4e9, user_id: '00000000-0000-4000-8000-000000000001', email: 'a@example.com' })));
    await c.addInitScript(() => { const w = window as any; w.longTotal = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) w.longTotal += e.duration; }).observe({ type: 'longtask', buffered: true }); });
    await c.route('**/*', async r => { const q = r.request(), u = new URL(q.url()); await new Promise(x => setTimeout(x, 80));
      const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }; const json = (x: unknown) => r.fulfill({ contentType: 'application/json', headers: H, body: JSON.stringify(x) });
      if (u.pathname === '/gtag/js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(gtag) });
      if (/google/.test(u.hostname)) return r.fulfill({ status: 204 });
      if (u.hostname === 'sample.supabase.co') { if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H }); if (u.pathname.includes('/profiles')) return json([{ home_stream: 'FL' }]); let d = {}; try { d = JSON.parse(q.postData() ?? '{}'); } catch { /* */ } return json(sampleAnswer(u.pathname.split('/').pop()!, d, false)); }
      if (u.hostname !== APP_H) return r.abort();
      let f = path.join(dir, decodeURIComponent(u.pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html'); return r.fulfill({ body: fs.readFileSync(f), contentType: T[path.extname(f)] ?? 'application/octet-stream' }); });
    await p.goto(`https://${APP_H}${page}`, { waitUntil: 'commit' });
    if (page === '/home') await p.waitForFunction(() => /\b\d\s*\n?\s*\d\s*\n?\s*\d\b/.test(document.querySelector('#root')?.textContent ?? '') && /Today's Signals/.test(document.body.innerText), null, { polling: 'raf' });
    else await p.waitForFunction(() => !document.getElementById('hmf') && !!document.querySelector('#root input'), null, { polling: 'raf' });   // the app's own form has taken over
    const t = await p.evaluate(() => performance.now()); (got[`${page} ${label}`] ??= []).push(t);
    await p.waitForTimeout(4000); (got[`${page} ${label} busy`] ??= []).push(await p.evaluate(() => (window as any).longTotal)); await c.close();
  }
  for (const k of Object.keys(got).sort()) console.log(k.padEnd(22), 'median', Math.round(med(got[k])), 'ms  range', Math.round(Math.min(...got[k])), 'to', Math.round(Math.max(...got[k])));
  await b.close();
})();
