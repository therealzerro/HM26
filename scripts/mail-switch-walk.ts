/** MAIL-SWITCHES-1: the operator's own steps on the SAMPLE console, at phone size. `npm run console:build -- --sample`, then tsx scripts/mail-switch-walk.ts <out-dir>. No network. */
import { chromium } from 'playwright'; import { mkdirSync, readFileSync } from 'fs'; import { join } from 'path';
const out = process.argv[2]; if (!out) { console.error('usage: mail-switch-walk.ts <out-dir>'); process.exit(1); }
const dist = join(__dirname, '..', 'console', 'dist'), types: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
(async () => {
  mkdirSync(out, { recursive: true }); const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await page.route('**/*', r => { const u = new URL(r.request().url()); if (u.host !== 'console.test') return r.abort(); const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1); try { return r.fulfill({ body: readFileSync(join(dist, f)), contentType: types[f.split('.').pop()!] ?? 'text/plain' }); } catch { return r.fulfill({ status: 404 }); } });
  const go = async (place: string, section: string) => { await page.getByRole('navigation').getByRole('button', { name: place }).click(); await page.getByRole('tab', { name: new RegExp('^' + section) }).click(); await page.waitForTimeout(400); };
  const card = (name: string) => page.locator('article.switch', { hasText: name }).first();
  const press = async (name: string) => { const c = card(name); await c.getByRole('button', { name: 'Turn on' }).click(); await c.getByLabel(/^Reason for/).fill('approved'); await c.getByLabel('Type TURN ON to confirm').fill('TURN ON'); const code = c.getByLabel('A new 6-digit authenticator code'); if (await code.count()) await code.fill('123456'); await c.getByRole('button', { name: 'Confirm' }).click(); await page.waitForTimeout(600); };
  const say = (ok: boolean, w: string) => { console.log(`${ok ? '✓' : '✗'} ${w}`); if (!ok) process.exitCode = 1; };
  await page.goto('http://console.test/'); await go('Growth', 'Email list');
  const r1 = page.locator('section[data-press=R1]'), r2 = page.locator('section[data-press=R2]'), send = (c: typeof r1) => c.getByRole('button', { name: 'Send to them' });
  say(await send(r1).isDisabled() && await send(r2).isDisabled(), 'list mail off: neither card can send');
  await go('Settings', 'Switches'); for (const n of ['List mail (R1 and R2)', 'List email (L1)', 'Free member email (F1)']) say(/^OFF/.test((await card(n).locator('h3').innerText()).trim()), `${n} is OFF`);
  await press('List email (L1)'); say((await card('List email (L1)').innerText()).includes('its launch check did not pass'), 'L1 is refused while list mail is off'); await go('Growth', 'Email list'); await go('Settings', 'Switches');
  await press('List mail (R1 and R2)'); say(/^ON/.test((await card('List mail (R1 and R2)').locator('h3').innerText()).trim()), 'list mail turns on');
  for (const n of ['List email (L1)', 'Free member email (F1)']) say(/^OFF/.test((await card(n).locator('h3').innerText()).trim()), `${n} is still OFF`);
  await card('List mail (R1 and R2)').scrollIntoViewIfNeeded(); await page.screenshot({ path: join(out, 'switches_390.png') });
  await go('Growth', 'Email list'); say(await send(r1).isEnabled() && await send(r2).isEnabled(), 'both cards can send'); say((await page.locator('main').innerText()).includes('Both daily emails (L1, F1) are off'), 'the page says both daily emails are off');
  await send(r1).click(); await page.waitForTimeout(200); await r1.scrollIntoViewIfNeeded(); await page.screenshot({ path: join(out, 'r1_ask_390.png') }); say(await r1.getByRole('button', { name: /^Yes, send to/ }).isVisible(), 'R1 asks once more, with the number');
  say(await page.evaluate(() => document.documentElement.scrollWidth <= 390), 'nothing wider than the screen'); await b.close();
})();
