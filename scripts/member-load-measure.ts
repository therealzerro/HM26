/**
 * Web app review A3 — first load of Home on a throttled phone profile, from a LOCAL member build with SAMPLE rows.
 * The built files are served brotli-compressed (as the host does). Server answers are stubbed and instant, so the
 * figures are the app's own cost: download, parse, first paint, and the moment the first board number can be read.
 *
 *   npx tsx scripts/member-load-measure.ts <built-dir> [runs]
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { chromium, devices } from 'playwright';
import { sampleAnswer } from './member-sample';

const dir = process.argv[2]; const RUNS = Number(process.argv[3] ?? 3);
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json', '.ico': 'image/x-icon' };
const cache = new Map<string, Buffer>();
const server = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let f = path.join(dir, p);
  if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
  const text = ['.js', '.html', '.css', '.json'].includes(path.extname(f));
  if (!cache.has(f)) cache.set(f, text ? zlib.brotliCompressSync(fs.readFileSync(f), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }) : fs.readFileSync(f));
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream', ...(text ? { 'Content-Encoding': 'br' } : {}), 'Cache-Control': 'no-store' }); res.end(cache.get(f));
});
// kbps down, kbps up, round trip ms, CPU slowdown
const NETS: Record<string, [number, number, number, number]> = { 'slow 4G, CPU 4x': [1600, 750, 150, 4], 'fast 4G, CPU 4x': [9000, 9000, 60, 4], 'no throttle': [0, 0, 0, 1] };
const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

(async () => {
  await new Promise<void>(r => server.listen(0, r));
  const base = `http://localhost:${(server.address() as { port: number }).port}`;
  const browser = await chromium.launch();
  for (const [label, [down, up, rtt, cpu]] of Object.entries(NETS)) {
    const fcp: number[] = [], usable: number[] = [], bytes: number[] = [], reqs: number[] = [], scriptMs: number[] = [];
    for (let i = 0; i < RUNS; i++) {
      const ctx = await browser.newContext({ ...devices['Pixel 5'] });
      await ctx.addInitScript(() => { localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'sample', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'sample@example.com' })); });
      await ctx.route(u => u.hostname.endsWith('supabase.co'), route => { const body = (() => { try { return JSON.parse(route.request().postData() ?? '{}'); } catch { return {}; } })(); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sampleAnswer(new URL(route.request().url()).pathname.split('/').pop(), body, false)) }); });
      await ctx.route(u => u.hostname !== 'localhost' && !u.hostname.endsWith('supabase.co'), route => route.abort());
      const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.enable');
      if (down) await cdp.send('Network.emulateNetworkConditions', { offline: false, downloadThroughput: down * 125, uploadThroughput: up * 125, latency: rtt });
      if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
      let total = 0, n = 0; cdp.on('Network.loadingFinished', (e: { encodedDataLength: number }) => { total += e.encodedDataLength; n++; });
      const t0 = Date.now();
      await page.goto(base + '/home', { waitUntil: 'commit', timeout: 120000 });
      await page.getByText('Posted 1st', { exact: false }).first().waitFor({ timeout: 120000 });   // the first board number's card is on screen
      usable.push(Date.now() - t0);
      const m = await page.evaluate(() => ({ fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? -1, script: (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter(r => r.name.endsWith('.js')).reduce((a, r) => a + r.duration, 0) }));
      fcp.push(Math.round(m.fcp)); scriptMs.push(Math.round(m.script)); await page.waitForTimeout(1500); bytes.push(total); reqs.push(n);
      await ctx.close();
    }
    console.log(`${label.padEnd(18)} first paint ${(med(fcp) / 1000).toFixed(1)} s · script download ${(med(scriptMs) / 1000).toFixed(1)} s · first board number readable ${(med(usable) / 1000).toFixed(1)} s · ${Math.round(med(bytes) / 1024)} KB over ${med(reqs)} requests   (median of ${RUNS}; all runs usable: ${usable.map(x => (x / 1000).toFixed(1)).join(', ')})`);
  }
  const js = fs.readdirSync(path.join(dir, '_expo/static/js/web')).filter(f => f.endsWith('.js')).map(f => path.join(dir, '_expo/static/js/web', f));
  for (const f of js) console.log(`script ${path.basename(f).slice(0, 14)}…  raw ${Math.round(fs.statSync(f).size / 1024)} KB · gzip ${Math.round(zlib.gzipSync(fs.readFileSync(f), { level: 9 }).length / 1024)} KB · brotli ${Math.round(zlib.brotliCompressSync(fs.readFileSync(f)).length / 1024)} KB`);
  await browser.close(); server.close();
})();
