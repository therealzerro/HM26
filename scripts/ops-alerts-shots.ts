/** OPS-ALERTS-1: the new-member email, the digest and a burst on a phone, and the console's Alerts card on its SAMPLE build. Made-up rows. WK=1 = Safari's engine, checks only.
 *   npx tsx console/build.ts --sample && npx tsx scripts/ops-alerts-shots.ts <out-dir> */
import { chromium, webkit } from 'playwright';
import { mkdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { ALERT_KINDS, composeAlert, sampleAlert } from '../lib/opsAlerts';
const out = process.argv[2]; if (!out) { console.error('usage: ops-alerts-shots.ts <out-dir>'); process.exit(1); }
const dist = join(__dirname, '..', 'console', 'dist'), NOW = '2026-12-19T14:31:00Z', WK = !!process.env.WK; let bad = 0;
const say = (ok: boolean, what: string) => { if (!ok) bad++; console.log(`${ok ? 'ok    ' : 'BROKEN'} ${what}`); };
(async () => {
  mkdirSync(out, { recursive: true }); const b = await (WK ? webkit : chromium).launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true }); await ctx.clock.setFixedTime(new Date(NOW));
  const wide = (p: import('playwright').Page) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  for (const k of ALERT_KINDS) {
    const s = sampleAlert(k, NOW), m = composeAlert(k, s.items, s.digest, { console: 'https://console.example' })!, p = await ctx.newPage(); await p.setContent(m.html);
    say(await wide(p) <= 0, `${k}: ${m.subject}`); if (!WK && ['member', 'digest', 'pro'].includes(k)) await p.screenshot({ path: join(out, `mail_${k}.png`), fullPage: true }); await p.close();
  }
  const p = await ctx.newPage(); p.on('pageerror', e => say(false, 'page error: ' + e.message));
  await p.route('**/*', r => { const u = new URL(r.request().url()), f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1); if (u.host !== 'console.test') return r.abort();
    try { return r.fulfill({ body: readFileSync(join(dist, f)), contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html' }); } catch { return r.fulfill({ status: 404, body: '' }); } });
  await p.goto('http://console.test/'); await p.locator('nav.areas button', { hasText: 'Settings' }).tap(); const sw = p.getByRole('button', { name: 'Switches', exact: true }); if (await sw.count()) await sw.first().tap();
  const card = p.locator('.alerts'); await card.waitFor(); say(await card.locator('.alert-row').count() === ALERT_KINDS.length + 1, 'one row a kind, and the scheduled check'); say(await card.getByRole('button', { name: 'Turn off' }).count() === ALERT_KINDS.length + 1, 'all on');
  await card.getByRole('button', { name: 'Turn off' }).first().tap(); await card.getByRole('button', { name: 'Turn on' }).waitFor(); say(true, 'one tap turns one off'); await card.getByRole('button', { name: 'Turn on' }).tap();
  await card.getByRole('button', { name: 'Send me a test' }).first().tap(); await card.getByText('New member: Sent to your address.', { exact: false }).waitFor(); say(true, 'a test says it went');
  const small = await card.locator('button').evaluateAll(x => x.filter(e => e.getBoundingClientRect().height < 44).length); say(small === 0 && await wide(p) <= 0, `no sideways scroll, ${small} buttons under 44 px`);
  await p.addStyleTag({ content: 'nav.areas{display:none!important}' });
  if (!WK) await card.screenshot({ path: join(out, 'card_390.png') }); await b.close(); console.log(bad ? `${bad} BROKEN` : 'all ok'); process.exit(bad ? 1 : 0);
})();
