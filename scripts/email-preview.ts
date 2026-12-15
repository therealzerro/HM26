/**
 * MKT-110 — draws the welcome email as local pages so it can be looked at. SENDS NOTHING.
 *   npm run email:preview -- --date 2026-12-15 --numbers 681,094,640,034,843,854 --set "8:23 AM" [--out <dir>]
 * Three pages, each at phone and desktop width:
 *   today    the board dated today, with the picture
 *   older    the same board read one day later ("The board for {date}")
 *   nopic    today's board with no hosted picture: the six-tile grid
 * The unsubscribe link, the postal address and the web app address in the preview are SAMPLES:
 * none of the three exists yet.
 */
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { chromium } from 'playwright';
import { DEFAULT_PRO_FACEBOOK_URL, renderLeadEmail, type LeadEmailInput } from '../lib/leadEmail';
import { SEARCH_SITE_HOST } from '../constants/searchSite';
import { SITE } from '../site/config';
import { stillPath } from './email-board-still';

const arg = (k: string, d = '') => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const nextDay = (d: string) => new Date(Date.parse(d + 'T12:00:00Z') + 86_400_000).toISOString().slice(0, 10);
(async () => {
  const date = arg('--date'); const numbers = arg('--numbers').split(',').filter(Boolean); const out = arg('--out', '_mkt110_shots');
  if (!existsSync(stillPath(date))) { console.error(`No board picture for ${date}. Run: npm run email:board -- --date ${date}`); process.exit(1); }
  mkdirSync(out, { recursive: true }); copyFileSync(stillPath(date), join(out, 'board.jpg'));
  const PIC = 'https://sample.invalid/board.jpg';
  const base: LeadEmailInput = {
    date, today: date, numbers, setAt: arg('--set') || undefined, setBeforeDraws: true, energies: [95, 93, 97, 91, 90, 88], // sample ENERGY values for the picture only
    webAppUrl: `https://app.${SEARCH_SITE_HOST}/sign-in`, freeGroupUrl: SITE.freeGroupFallback, proSiteUrl: SITE.siteDoors.proCheckoutUrl, proFacebookUrl: DEFAULT_PRO_FACEBOOK_URL,
    gradedUrl: SITE.origin + '/today/', unsubscribeUrl: 'https://sample.invalid/unsubscribe', postalAddress: 'SAMPLE — postal address goes here',
  };
  // MKT-111: today's board is open, so it goes out as the tile grid (reel look, ENERGY line). A picture is for a fully graded day only.
  const kinds: [string, LeadEmailInput][] = [['today', base], ['older', { ...base, today: nextDay(date), imageUrl: PIC, graded: true }], ['nopic', { ...base, today: nextDay(date) }]];
  const b = await chromium.launch();
  for (const [kind, input] of kinds) {
    const mail = renderLeadEmail(input);
    writeFileSync(join(out, `email_${kind}.html`), mail.html.replace(PIC, 'board.jpg')); writeFileSync(join(out, `email_${kind}.txt`), `Subject: ${mail.subject}\n\n${mail.text}\n`);
    for (const [name, w] of [['phone', 390], ['desktop', 700]] as const) {
      const p = await b.newPage({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2 });
      await p.goto('file://' + join(process.cwd(), out, `email_${kind}.html`)); await p.screenshot({ path: join(out, `email_${kind}_${name}.png`), fullPage: true }); await p.close();
    }
    console.log(`${kind}: Subject: ${mail.subject} (${Buffer.byteLength(mail.html)} bytes of HTML)`);
  }
  await b.close();
  console.log(`wrote ${out}/email_{today,older,nopic}.html, .txt and _phone / _desktop .png. Nothing was sent.`);
})();
