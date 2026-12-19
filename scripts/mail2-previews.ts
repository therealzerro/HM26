/**
 * MAIL-2 previews: the first two kinds to turn on (the list email L1, the Free member email F1), built the way the function builds
 * them (lib/listMail.ts compose, with made-up rows and a made-up postal address), light and dark, at 390 and 600. Sends nothing.
 * Also the settings page at 390.   npx tsx scripts/mail2-previews.ts [out-dir]      default docs/mail2
 */
import { chromium } from 'playwright';
import { faint } from './mail-contrast';
import { mkdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { compose, composeP1, composePress, type Person, type RunData } from '../lib/listMail';
import { sampleScores } from './mail1-sample';
import { goLink, leadLink, settingsLink, settingsPage } from '../supabase/functions/_shared/leadLink';

const BASE = 'https://example.supabase.co/functions/v1/lead-unsubscribe', TOKEN = '16.' + 'a'.repeat(43);
const links = { unsubscribe: leadLink(BASE, TOKEN), settings: settingsLink(BASE, TOKEN), go: (d: string) => goLink(BASE, TOKEN, d) };
const person = (over: Partial<Person>): Person => ({ lead: 42, email: 'reader@example.com', cadence: 'daily', consent: '2026-12-15a', chosen: false, stream: 'florida', joined: '2026-12-15', last_click: null, ever: 0,
  next_l: 1, farewell_sent: false, next_b: 1, hours_since_benefit: null, sent_today: 0, member: false, home: null, pro: false, week_start: null, week_end: null, week_on: false, plays: 0, tracked: 0, ...over });
const data: RunData = { today: '2026-12-18', board: ['418', '905', '273', '660', '137', '582'], board_before: true, pro_week_open: true,
  yesterday: ['274', '016', '583', '729', '340', '891'].map((n, i) => ({ n, match: i === 0 ? { j: 'FL', session: 'midday', exact: true } : i === 3 ? { j: 'TX', session: 'evening', exact: false } : null })),
  midday_board: ['061', '447', '928', '305', '712', '859'], evening_board: ['230', '674', '519', '088', '946', '127'],
  tiles: { allday: sampleScores(['418', '905', '273', '660', '137', '582']), cover: sampleScores(['418', '905', '273', '660', '137', '582']) },
  pro_at: '2026-12-18T13:20:00Z', middays: { FL: { number: '471', date: '2026-12-17' } } };

(async () => {
  const out = process.argv[2] ?? join(__dirname, '..', 'docs', 'mail2');
  mkdirSync(out, { recursive: true });
  const anchor = readFileSync(join(__dirname, '..', 'site', 'assets', 'anchor.jpg'));
  const mails = ([['L1', person({})], ['F1', person({ member: true, home: 'FL' })]] as const).map(([id, p]) => { const m = compose(p, id, data, links, '100 Sample Street, Sample City, ST 00000'); if (!('mail' in m)) throw new Error(`${id}: ${m.refusal}`); return m.mail; });
  // ROSTER-MAIL-1: with a name and without one.
  if (process.argv.includes('--roster')) { mails.length = 0; for (const [tag, name] of [['R1', 'Ann Sample'], ['R1_no_name', null], ['R2', 'week'], ['R2_no_week', null]] as const) { const m = composePress(tag.slice(0, 2) as 'R1', { name, week: name === 'week' }, data.today, links, '100 Sample Street, Sample City, ST 00000', data.tiles); if (!('mail' in m)) throw new Error(m.refusal); mails.push({ ...m.mail, id: tag as 'R1' }); } }
  // OPEN-TIMES-1: P1, with plain counting numbers so nobody takes them for a day's boards.
  if (process.argv.includes('--p1')) { mails.length = 0; const b = (xs: string[]) => sampleScores(xs), m = composeP1(data.today, { allday: b(['111', '122', '133', '144', '155', '166']), midday: b(['211', '222', '233', '244', '255', '266']), evening: b(['311', '322', '333', '344', '355', '366']) }, links, '100 Sample Street, Sample City, ST 00000'); if ('refusal' in m) throw new Error(m.refusal); mails.push({ ...m.mail, id: 'P1' } as never); }
  const browser = await chromium.launch(); let n = 0;
  for (const scheme of ['light', 'dark'] as const) for (const width of [390, 600]) {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme });
    await ctx.route('**/*', r => (r.request().url().endsWith('/anchor.jpg') ? r.fulfill({ body: anchor, contentType: 'image/jpeg' }) : r.request().url().startsWith('data:') || r.request().url() === 'about:blank' ? r.continue() : r.abort()));
    for (const m of mails) {
      const page = await ctx.newPage(); await page.setContent(m.html, { waitUntil: 'load' });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 0) throw new Error(`${m.id} ${scheme} ${width}: ${over}px too wide`);
      const dim = await faint(page); if (dim.length) throw new Error(`${m.id} ${scheme}: hard to read: ${[...new Set(dim)].join('; ')}`);
      await page.screenshot({ path: join(out, `${m.id}_${scheme}_${width}.png`), fullPage: true }); await page.close(); n++;
    }
    if (width === 390) { const page = await ctx.newPage(); await page.setContent(settingsPage('ask', TOKEN, 'daily'), { waitUntil: 'load' }); await page.screenshot({ path: join(out, `settings_${scheme}_390.png`), fullPage: true }); await page.close(); n++; }
    await ctx.close();
  }
  await browser.close();
  console.log(`MAIL-2 previews: ${n} pictures in ${out}; no overflow at 390 or 600`);
  for (const m of mails) console.log(`${m.id}: "${m.subject}" / "${m.preheader}"`);
})().catch(e => { console.error(String(e)); process.exit(1); });
