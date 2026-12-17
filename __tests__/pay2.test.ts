/**
 * ORDER PAY-2 (Ledger 12/16 11:18 PM): two ways to pay, until cards on the site.
 * One main button "Get Pro: pay by card through Facebook" → SOCIAL_PRO_URL with "Card payments are handled by Facebook." under it;
 * the text link "or pay with crypto" only while payments are live; the roster line on the Pro sheet.
 * Day-6 Pro week card, Pro sheet (= the Home and Account Pro card), the site's Pro page and home plan card.
 */
import fs from 'fs';
import path from 'path';
import { PAY_COPY, PAYMENTS_LIVE_PAGES, cryptoUrl } from '@/constants/payCopy';
import { PAYMENTS_LIVE } from '@/supabase/functions/_shared/payments';
import { annualLine, PRO_ANNUAL_USD, PRO_SITE_CHECKOUT_URL } from '@/constants/proOffer';
import { PRO_WEEK_COPY } from '@/constants/proWeekCopy';
import { buildSite } from '@/site/build';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const fixtures = path.join(__dirname, '..', 'site', 'fixtures', 'sample.json');

describe('PAY-2', () => {
  it('the words, exactly as ordered', () => {
    expect(PAY_COPY).toEqual({
      main: 'Get Pro: pay by card through Facebook',
      cardLine: 'Card payments are handled by Facebook.',
      crypto: 'or pay with crypto',
      roster: 'Already subscribed on Facebook? Pro turns on when you sign in with the same email.',
    });
    expect(PRO_WEEK_COPY.daySixButton).toBe(PAY_COPY.main);
  });
  it('the crypto link: only with payments live AND a checkout address; today it is hidden', () => {
    expect(cryptoUrl('https://x.example/pay', true)).toBe('https://x.example/pay');
    expect(cryptoUrl('https://x.example/pay', false)).toBeNull();
    expect(cryptoUrl('', true)).toBeNull();
    expect(PAYMENTS_LIVE).toBe(false);
    expect(PAYMENTS_LIVE_PAGES).toBe(PAYMENTS_LIVE);   // the pages' mirror and the server switch move together
    expect(cryptoUrl(PRO_SITE_CHECKOUT_URL)).toBeNull();
  });
  it('CTA-2 item 8: the yearly plan is said only beside a checkout that can take it, never at the Facebook door', () => {
    expect(annualLine(null)).toBeNull();
    expect(annualLine('https://x.example/pay')).toBe(`Or $${PRO_ANNUAL_USD.toFixed(2)} a year: $3.75 a month, paid yearly.`);
    for (const f of ['components/member/ProCovered.tsx', 'components/member/ProWeek.tsx']) expect(read(f)).toMatch(/\{crypto \? <Text[^\n]*annualLine\(crypto\)/);
    const files = buildSite({ fixtures }).files;
    for (const [f, h] of Object.entries(files) as [string, string][]) if (f.endsWith('.html')) expect([f, /paid yearly/.test(h)]).toEqual([f, false]);   // payments are off today
  });
  it('no server file reaches the member bundle: payCopy imports nothing (metro.config.js stops the build otherwise)', () => {
    expect(read('constants/payCopy.ts')).not.toMatch(/^import /m);
    for (const f of ['constants/proWeekCopy.ts', 'constants/proOffer.ts']) expect(read(f)).not.toMatch(/from '[^']*supabase\//);
  });
  it('the app: Pro sheet and day-6 card draw the main button, the card line, the crypto link only via cryptoUrl; the sheet has the roster line', () => {
    const pc = read('components/member/ProCovered.tsx'), pw = read('components/member/ProWeek.tsx');
    for (const src of [pc, pw]) {
      expect(src).toContain('{PAY_COPY.cardLine}');
      expect(src).toContain('const crypto = cryptoUrl(PRO_SITE_CHECKOUT_URL);');
      expect(src).toMatch(/\{crypto \? \(/);
    }
    expect(pc.indexOf('{PRO_COPY.facebook}')).toBeLessThan(pc.indexOf('{PAY_COPY.cardLine}'));
    expect(pc).toContain('{PAY_COPY.roster}');
    expect(pw.indexOf('{W.daySixButton}')).toBeLessThan(pw.indexOf('{PAY_COPY.cardLine}'));
    // the Home Pro card is the same block
    expect(read('components/member/MemberHome.tsx')).toContain('<ProBlock origin="home" />');
  });
  it('the site: Pro page and home plan card, payments off → one card button + line, no crypto, no "opening soon"', () => {
    const files = buildSite({ fixtures }).files;
    for (const f of ['pro/index.html', 'index.html']) {
      const h = files[f];
      expect(h).toContain(`>${PAY_COPY.main}</a>`);
      expect(h).toContain(PAY_COPY.cardLine);
      expect(h).not.toMatch(/pay with crypto|Opening soon|Go Pro on Facebook|Go Pro on the site/);
    }
    expect(files['pro/index.html']).toContain(PAY_COPY.roster);
  });
});
