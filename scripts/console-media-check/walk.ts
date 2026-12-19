/** CONSOLE-REELS-1 A: walks the Reels section on the sample build, both engines.  npx tsx console/build.ts --sample && npx tsx scripts/console-media-check/walk.ts <out-dir> */
import { chromium, webkit } from 'playwright'; import { readFileSync, mkdirSync } from 'fs'; import { join } from 'path'; import { COPY as C } from '../../console/copy';
const dist = join(__dirname, '../../console/dist'), out = process.argv[2]; mkdirSync(out, { recursive: true });
const T: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
(async () => { for (const [eng, w, ht] of [['cr', 320, 700], ['cr', 390, 844], ['cr', 820, 1180], ['cr', 1280, 900], ['wk', 390, 844], ['wk', 1280, 900]] as const) {
  const b = await (eng === 'wk' ? webkit : chromium).launch(); const c = await b.newContext({ viewport: { width: w, height: ht }, hasTouch: true, ...(eng === 'cr' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}) }); const p = await c.newPage(); const errs: string[] = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('**/*', r => { const u = new URL(r.request().url()); if (u.protocol === 'data:') return r.continue(); const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1); try { return r.fulfill({ body: readFileSync(join(dist, f)), contentType: T[f.split('.').pop()!] ?? 'application/octet-stream' }); } catch { return r.fulfill({ status: 404 }); } });
  await p.goto('https://console.test/'); await p.waitForTimeout(800);
  const nav = p.getByRole('navigation'); if (!(await nav.count())) { console.log('no nav:', (await p.locator('body').innerText()).slice(0, 300)); }
  await nav.getByRole('button', { name: 'Growth' }).click(); await p.getByRole('tab', { name: /^Reels/ }).click(); await p.locator('.reel').first().waitFor();
  await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${eng}_${w}.png`, fullPage: true });
  const ok = (n: string, v: boolean) => console.log(eng, w, v ? 'PASS' : 'FAIL', n);
  ok('10 reels', await p.locator('.reel').count() === 10);
  ok('no sideways scroll', await p.evaluate('document.documentElement.scrollWidth <= innerWidth') as boolean);
  ok('targets 44', await p.evaluate(`[...document.querySelectorAll('.reel button,.reel a,.reel summary,main input')].every(e => e.getBoundingClientRect().height >= 44)`) as boolean);
  ok('field 16px', await p.evaluate(`[...document.querySelectorAll('main input')].every(e => parseFloat(getComputedStyle(e).fontSize) >= 16)`) as boolean);
  const card = p.locator('.reel[data-kind=midday_pro]');
  if (eng === 'cr') { await card.getByRole('button', { name: 'Copy caption' }).click(); ok('copied exactly', await p.evaluate('navigator.clipboard.readText()') === 'Sample caption for midday_pro.\n\nSecond line.'); ok('says Copied', await card.getByRole('button', { name: 'Copied' }).count() === 1); }
  ok('verify has both', await p.locator('.reel[data-kind=verify]').getByRole('button', { name: /^Copy for (Free|Pro)$/ }).count() === 2);
  const tot = () => p.locator('.totals').innerText(); ok('2 of 10', (await tot()).startsWith('2 of 10'));
  await card.getByRole('button', { name: 'Mark posted' }).click(); await card.getByRole('button', { name: 'Undo' }).waitFor(); ok('posted, 3 of 10', (await tot()).startsWith('3 of 10') && /Posted/.test(await card.locator('.state').innerText()));
  await card.getByRole('button', { name: 'Undo' }).click(); await card.getByRole('button', { name: 'Yes, take it back' }).click(); await card.getByRole('button', { name: 'Mark posted' }).waitFor(); ok('taken back, 2 of 10', (await tot()).startsWith('2 of 10'));
  // Part B: the button asks once, then shows the run.
  const go = p.getByRole('button', { name: "Assemble today's reels" }); await go.click(); ok('asks once, with the minutes', /This takes about 58 minutes/.test(await p.locator('main').innerText())); await p.screenshot({ path: `${out}/${eng}_${w}_ask.png` });
  await p.getByRole('button', { name: 'Yes, assemble them' }).click(); await p.getByText(/Running since/).waitFor(); ok('no stray word', !/null|undefined|false/.test(await p.locator('main').innerText())); ok('running, and no second button', await go.count() === 0); await p.screenshot({ path: `${out}/${eng}_${w}_running.png` });
  await p.locator('main input[type=date]').fill('2026-01-02'); await p.waitForTimeout(400); ok('empty day says so', /No reel was made/.test(await p.locator('main').innerText())); ok('no page error ' + errs.join(), !errs.length);
  // REEL-MIDDAY-1: the greyed button with each reason, the ready one, and the run.
  const D = C.reels.midday, mid = p.locator('.run-midday'), btn = mid.getByRole('button', { name: D.go });
  const open = async (at: string) => { await p.goto('https://console.test/?midday=' + at); await p.getByRole('navigation').getByRole('button', { name: 'Growth' }).click(); await p.getByRole('tab', { name: /^Reels/ }).click(); await mid.waitFor(); await p.waitForTimeout(250); };
  for (const why of ['results', 'none', 'made', 'posted', 'partial', 'evening'] as const) { await open(why); ok('greyed: ' + why, await btn.isDisabled() && (await mid.innerText()).includes(D.why[why])); if (['results', 'none', 'made'].includes(why)) await p.screenshot({ path: `${out}/${eng}_${w}_midday_${why}.png` }); }
  await open('few'); await btn.click(); ok('too few runs: says so', (await mid.innerText()).includes(D.few));
  await open('ready'); ok('ready', await btn.isEnabled()); await p.screenshot({ path: `${out}/${eng}_${w}_midday_ready.png` }); await btn.click(); ok('asks once, with the minutes', (await mid.innerText()).includes('about 22 minutes')); await mid.getByRole('button', { name: D.yes }).click(); await mid.getByText(/Running since/).waitFor();
  ok('running: time left, no button', /About 1[34] min left/.test(await mid.innerText()) && await btn.count() === 0); ok('midday targets 44, no sideways scroll', await p.evaluate(`document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.run-midday button')].every(e => e.getBoundingClientRect().height >= 44)`) as boolean);
  await p.screenshot({ path: `${out}/${eng}_${w}_midday_running.png` });
  await open('made'); const sd = p.locator('.reel[data-kind=verify_midday]'); ok('its card: a copy button for each place', await sd.getByRole('button', { name: /^Copy for (Page|Free group)$/ }).count() === 2); await sd.screenshot({ path: `${out}/${eng}_${w}_midday_card.png` }); ok('no page error at the end ' + errs.join(), !errs.length);
  await b.close(); } })();
