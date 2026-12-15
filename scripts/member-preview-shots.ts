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

const et = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const today = et(new Date());
const day = (n: number) => new Date(Date.parse(today + 'T12:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
const SAMPLE = ['681', '274', '905', '338', '160', '729'];
const rnd = (seed: number) => { const x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x); };
function boards(from: string, to: string, pro: boolean) {
  const rows: unknown[] = [];
  for (let i = -44; i <= 0; i++) {
    const d = day(i); if (d < from || d > to) continue;
    for (const [si, scope] of (['allday', 'midday', 'evening'] as const).entries()) {
      if (!pro && i === 0 && scope !== 'allday') continue;
      SAMPLE.forEach((n, k) => rows.push({ slate_date: d, scope, rank: k + 1, posted_order: i === 0 ? String((Number(n) + si * 111) % 1000).padStart(3, '0') : String(Math.floor(rnd(i * 31 + si * 7 + k) * 1000)).padStart(3, '0'), combo_set: n, board_set_at: `${d}T12:5${k}:00Z`,
        energy_score: Math.round(98 - k * 7 - rnd(i + k) * 6), signal_box: 0.9 - k * 0.09, signal_pburst: 0.75 - k * 0.07, signal_co: 0.6 + (k % 2) * 0.2, signal_burst: 0.4 + k * 0.05 }));
    }
  }
  return rows;
}
const matches = (from: string, to: string) => [
  { slate_date: today, scope: 'allday', rank: 2, posted_order: '274', jurisdiction: 'FL', session: 'midday', result_digits: '274', match_type: 'straight' },
  { slate_date: today, scope: 'allday', rank: 4, posted_order: '338', jurisdiction: 'NJ', session: 'midday', result_digits: '833', match_type: 'box' },
  { slate_date: day(-1), scope: 'allday', rank: 1, posted_order: '512', jurisdiction: 'GA', session: 'evening', result_digits: '215', match_type: 'box' },
].filter(m => m.slate_date >= from && m.slate_date <= to);
const results = (from: string, to: string) => [0, -1, -2, -3, -4, -5, -6, -7, -8].flatMap(n => ['FL', 'NJ', 'GA', 'TX', 'NY'].flatMap((j, i) => (['midday', 'evening'] as const).map((s, k) => ({ date_et: day(n), jurisdiction: j, game: 'Pick 3', session: s, result_digits: n === 0 && j === 'NJ' && k === 0 ? '833' : n === -1 && j === 'GA' && k === 1 ? '215' : String((i * 173 + k * 419 + 274 - n * 57) % 1000).padStart(3, '0'), comboset_sorted: '' })))).filter(r => r.date_et >= from && r.date_et <= to);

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
      if (fn === 'member_access') return json({ pro, history_from: day(-44), results_from: '2026-01-01', signal_checks_left: null, today_et: today, boards_today: pro ? { allday: 'written', midday: 'written', evening: 'written' } : { allday: 'written' } });
      if (fn === 'member_boards') return json(boards(body.p_from, body.p_to, pro));
      if (fn === 'member_matches') return json(matches(body.p_from, body.p_to));
      if (fn === 'member_results') return json(results(body.p_from, body.p_to));
      if (fn === 'member_signal_check') return json({ allowed: true, left: null, score: 98, readings: { box: 0.9, pburst: 0.7, co: 0.6, dgc: 0.4 }, on_boards: ['allday'], drawn_30: 13, latest: { date: day(-7), stream: 'DC', session: 'evening', digits: '681' } , long: pro ? { from: '2026-04-09', draws: 18318, drawn: 115, since: 289, last: { date: day(-5), stream: 'MS', session: 'evening', digits: '580' }, pairs: [{ pair: '05', drawn: 983, last: day(-1) }, { pair: '08', drawn: 1011, last: day(-1) }, { pair: '58', drawn: 968, last: day(-2) }] } : null});
      if (fn === 'member_pattern') return json({ allowed: pro });
      if (fn === 'pro_entitlements') return json(pro ? [{ source: 'sample', starts_at: day(-30) + 'T00:00:00Z', expires_at: null, status: 'active' }] : []);
      if (fn === 'profiles') return json([{ home_stream: 'FL' }]);
      return json([]);
    });
    for (const p of PATHS) {
      const page = await ctx.newPage(); const errs: string[] = [];
      page.on('pageerror', e => errs.push(String(e)));
      // "/slates@Grid" or "/slates@Matches": open the path, then tap each named control in turn.
      const [addr, taps] = p.split('@');
      await page.goto(`http://localhost:${port}${addr}`, { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
      for (const t of (taps ?? '').split(',').filter(Boolean)) { await page.getByText(t, { exact: true }).first().click(); await page.waitForTimeout(600); }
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
