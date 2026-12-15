/**
 * MKT-110 — draws the sign-up email as a local page so it can be looked at. SENDS NOTHING.
 *   npm run email:preview -- --date 2026-12-15 --numbers 681,094,640,034,843,854 --set "8:23 AM" [--out <dir>]
 * The unsubscribe link and postal address in the preview are marked SAMPLE: neither exists yet.
 */
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { chromium } from 'playwright';
import { DEFAULT_PRO_FACEBOOK_URL, renderLeadEmail } from '../lib/leadEmail';
import { SITE } from '../site/config';
import { stillPath } from './email-board-still';

const arg = (k: string, d = '') => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
(async () => {
  const date = arg('--date'); const numbers = arg('--numbers').split(',').filter(Boolean); const out = arg('--out', '_mkt110_shots');
  if (!existsSync(stillPath(date))) { console.error(`No board picture for ${date}. Run: npm run email:board -- --date ${date}`); process.exit(1); }
  mkdirSync(out, { recursive: true }); copyFileSync(stillPath(date), join(out, 'board.jpg'));
  const mail = renderLeadEmail({
    date, numbers, setAt: arg('--set') || undefined, imageUrl: 'https://sample.invalid/board.jpg',
    freeGroupUrl: SITE.freeGroupFallback, freeAccountUrl: SITE.siteDoors.freeAccountUrl, proSiteUrl: SITE.siteDoors.proCheckoutUrl, proFacebookUrl: DEFAULT_PRO_FACEBOOK_URL,
    todayUrl: SITE.origin + '/today/', unsubscribeUrl: 'https://sample.invalid/unsubscribe', postalAddress: 'SAMPLE — postal address goes here',
  });
  writeFileSync(join(out, 'email.html'), mail.html.replace('https://sample.invalid/board.jpg', 'board.jpg')); writeFileSync(join(out, 'email.txt'), `Subject: ${mail.subject}\n\n${mail.text}\n`);
  const b = await chromium.launch();
  for (const [name, w] of [['phone', 390], ['desktop', 700]] as const) { const p = await b.newPage({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2 }); await p.goto('file://' + join(process.cwd(), out, 'email.html')); await p.screenshot({ path: join(out, `email_${name}.png`), fullPage: true }); await p.close(); }
  await b.close();
  console.log(`Subject: ${mail.subject}\nwrote ${out}/email.html, email.txt, email_phone.png, email_desktop.png (${Buffer.byteLength(mail.html)} bytes of HTML). Nothing was sent.`);
})();
