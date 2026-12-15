/**
 * MKT-108 M5 — phone-size screenshots of a LOCAL member build with SAMPLE data.
 * No sign-in and no server: every Supabase call is answered here with made-up rows,
 * so the numbers in the pictures are not real boards. Used to look at a screen before
 * it goes to the preview address.
 *
 *   bash scripts/build-member-web.sh ~/hm-preview
 *   npx tsx scripts/member-preview-shots.ts ~/hm-preview <out-dir> [path ...]
 *   A path may name controls to tap after it opens: /slates@Grid   /slates@Matches
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium, devices } from 'playwright';

const [dir, out, ...asked] = process.argv.slice(2);
if (!dir || !out) { console.error('usage: member-preview-shots.ts <built-dir> <out-dir> [path ...]'); process.exit(1); }
const PATHS = asked.length ? asked : ['/home', '/slates', '/replay', '/results', '/numbers', '/my-account', '/check', '/track-record', '/learn'];
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let f = path.join(dir, p);
  if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});

import { sampleAnswer } from './member-sample';


(async () => {
  await new Promise<void>(r => server.listen(0, r));
  const port = (server.address() as { port: number }).port;
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  let bad = 0;
  for (const tier of ['free', 'pro'] as const) {
    const pro = tier === 'pro';
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    await ctx.addInitScript(() => { localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'sample', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'sample@example.com' })); });
    await ctx.route(u => u.hostname.endsWith('supabase.co'), async route => {
      const u = new URL(route.request().url()); const body = (() => { try { return JSON.parse(route.request().postData() ?? '{}'); } catch { return {}; } })();
      const fn = u.pathname.split('/').pop();
      const json = (x: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
      return json(sampleAnswer(fn, body, pro));
    });
    for (const p of PATHS) {
      const page = await ctx.newPage(); const errs: string[] = [];
      page.on('pageerror', e => errs.push(String(e)));
      // "/slates@Grid" or "/slates@Matches": open the path, then tap each named control in turn.
      const [addr, taps] = p.split('@');
      await page.goto(`http://localhost:${port}${addr}`, { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
      // A Free member is sent off a Pro screen to the site's Pro page: then there is nothing to tap, and that page's errors are not ours.
      const away = () => !page.url().startsWith(`http://localhost:${port}`);
      for (const t of (taps ?? '').split(',').filter(Boolean)) { if (away()) break; await page.getByText(t, { exact: true }).first().click({ timeout: 8000 }); await page.waitForTimeout(600); }
      if (away()) { console.log(`→ ${tier} ${p}  sent to ${new URL(page.url()).origin}${new URL(page.url()).pathname}`); await page.close(); continue; }
      const name = `${tier}${p.replace(/[/?=&@,]/g, '_')}`;
      await page.screenshot({ path: path.join(out, `${name}.png`) });
      await page.setViewportSize({ width: 390, height: 3200 }); await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(out, `${name}_full.png`) });
      console.log(`${errs.length ? '✗' : '✓'} ${tier} ${p}${errs.length ? '  ' + errs[0].slice(0, 200) : ''}`); bad += errs.length;
      await page.close();
    }
    await ctx.close();
  }
  await browser.close(); server.close();
  process.exit(bad ? 1 : 0);
})();
