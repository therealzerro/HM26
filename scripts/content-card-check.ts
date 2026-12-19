/** CONTENT-LEDGER-1 C — the revenue card, SAMPLE build, both engines. Usage: tsx scripts/content-card-check.ts <out-dir> (console:build -- --sample first). No network. */
import { chromium, webkit } from 'playwright';
import { mkdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { COPY as C } from '../console/copy';

const out = process.argv[2], dist = join(__dirname, '..', 'console', 'dist'), types: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
(async () => {
  if (!out) throw new Error('usage: content-card-check.ts <out-dir>'); mkdirSync(out, { recursive: true }); let bad = 0;
  for (const [eng, kit] of [['chromium', chromium], ['webkit', webkit]] as const) { const b = await kit.launch();
    for (const w of [320, 390, 820, 1280]) {
      const p = await (await b.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', e => { bad++; console.log('FAULT', e.message); });
      await p.route('**/*', r => { const u = new URL(r.request().url()), f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1); if (u.host !== 'console.test') return r.abort(); try { return r.fulfill({ body: readFileSync(join(dist, f)), contentType: types[f.split('.').pop()!] ?? 'text/plain' }); } catch { return r.fulfill({ status: 404 }); } });
      await p.goto('http://console.test/'); await p.getByRole('navigation').getByRole('button', { name: C.areas.growth }).click(); await p.getByRole('heading', { name: C.content.title }).waitFor();
      for (const s of await p.locator('.fold>summary').all()) await s.click();
      const m = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, short: [...document.querySelectorAll('.fold summary')].filter(e => e.getBoundingClientRect().height < 44).length, wide: [...document.querySelectorAll('.stack:first-child table')].filter(t => t.scrollWidth > t.parentElement!.clientWidth + 1).length }));
      const ok = m.over <= 0 && !m.short && !m.wide; if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', eng, w, JSON.stringify(m));
      await p.locator('.stack').first().screenshot({ path: join(out, `${eng}_${w}.png`) });
    } await b.close(); }
  console.log(bad ? `${bad} FAULTS` : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
