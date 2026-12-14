/**
 * MKT-107 — the search-site build.
 *  - E2 / R3: the release clock, at three times of day. A board must never be
 *    in the HTML of any page before its release time.
 *  - The copy law passes on every page, with sample rows and with none.
 *  - Nothing of Meta's, no client script, no secret, noindex until launch.
 */
import { join } from 'node:path';
import { PRO_PRICE_DISPLAY } from '../constants/proOffer';
import { boardsIn, buildSite, summaryLine } from '../site/build';
import { isReleased, releaseInstant } from '../site/data';
import { lintText, VERBATIM } from '../site/lint';

const fixtures = join(__dirname, '..', 'site', 'fixtures', 'sample.json');
// December: Eastern time is UTC-5.
const at = (et: string) => new Date(`2026-12-14T${et}:00-05:00`);
const all = (now: Date) => {
  const r = buildSite({ now, fixtures });
  return { r, boards: new Set(r.pages.flatMap(p => boardsIn(p.html)).map(([s, d]) => `${s}:${d}`)) };
};

describe('release clock (R3)', () => {
  it('mirrors the SQL function', () => {
    expect(releaseInstant('2026-12-14', 'allday').toISOString()).toBe('2026-12-14T13:45:00.000Z');
    expect(releaseInstant('2026-12-14', 'midday').toISOString()).toBe('2026-12-14T21:30:00.000Z');
    expect(releaseInstant('2026-12-14', 'evening').toISOString()).toBe('2026-12-15T13:30:00.000Z');
    // Daylight time: UTC-4.
    expect(releaseInstant('2026-07-01', 'allday').toISOString()).toBe('2026-07-01T12:45:00.000Z');
    // The evening release that lands on the morning the clocks change.
    expect(releaseInstant('2026-10-31', 'evening').toISOString()).toBe('2026-11-01T13:30:00.000Z');
    expect(isReleased('2026-12-14', 'nope' as never, new Date('2099-01-01'))).toBe(false);
  });

  it('8:00 AM ET: yesterday\'s All-Day board, no board of today, no Evening board of yesterday', () => {
    const { r, boards } = all(at('08:00'));
    expect(r.findings).toEqual([]);
    expect(boards.has('allday:2026-12-13')).toBe(true);
    expect(boards.has('midday:2026-12-13')).toBe(true);
    expect(boards.has('evening:2026-12-12')).toBe(true);
    for (const b of ['allday:2026-12-14', 'midday:2026-12-14', 'evening:2026-12-14', 'evening:2026-12-13']) expect(boards.has(b)).toBe(false);
    for (const p of r.pages) expect(p.html).not.toMatch(/data-board="[a-z]+:2026-12-14"/);
  });

  it('8:44 AM ET is still before the All-Day release', () => {
    expect(all(at('08:44')).boards.has('allday:2026-12-14')).toBe(false);
  });

  it('8:50 AM ET: today\'s All-Day board and yesterday\'s Evening board; today\'s Midday and Evening held', () => {
    const { r, boards } = all(at('08:50'));
    expect(r.findings).toEqual([]);
    expect(boards.has('allday:2026-12-14')).toBe(true);
    expect(boards.has('evening:2026-12-13')).toBe(true);
    expect(boards.has('midday:2026-12-14')).toBe(false);
    expect(boards.has('evening:2026-12-14')).toBe(false);
  });

  it('4:35 PM ET: today\'s Midday board; today\'s Evening board still held', () => {
    const { r, boards } = all(at('16:35'));
    expect(r.findings).toEqual([]);
    expect(boards.has('midday:2026-12-14')).toBe(true);
    expect(boards.has('evening:2026-12-14')).toBe(false);
  });

  it('a held board\'s digits are nowhere in the built files', () => {
    const { r } = all(at('08:00'));
    const raw = require(fixtures) as { boards: { slate_date: string; scope: string; posted_order: string }[] };
    const held = raw.boards.filter(b => b.slate_date === '2026-12-14').map(b => b.posted_order);
    const shown = new Set(raw.boards.filter(b => b.slate_date < '2026-12-14').map(b => b.posted_order));
    const tiles = r.pages.flatMap(p => [...p.html.matchAll(/<div class="d">(\d{3})<\/div>/g)].map(m => m[1]));
    for (const h of held.filter(x => !shown.has(x))) expect(tiles).not.toContain(h);
  });
});

describe('pages', () => {
  const live = buildSite({ now: at('09:00'), fixtures });
  const empty = buildSite({ now: at('09:00'), empty: true });

  it('builds the launch set, with rows and with none, lint clean', () => {
    for (const r of [live, empty]) {
      expect(r.findings).toEqual([]);
      expect(r.pages.map(p => p.path).sort()).toEqual(['/', '/404.html', '/free/', '/how-it-works/', '/privacy/', '/pro/', '/record/', '/terms/', '/today/']);
    }
    expect(empty.pages.flatMap(p => boardsIn(p.html))).toEqual([]);
    expect(summaryLine(empty)).toMatch(/no rows/);
  });

  it('is noindex until launch and never indexes the pages.dev address', () => {
    for (const p of live.pages) { expect(p.index).toBe(false); expect(p.html).toContain('<meta name="robots" content="noindex">'); }
    expect(live.files['_headers']).toMatch(/\/\*\n[\s\S]*X-Robots-Tag: noindex/);
    expect(live.files['sitemap.xml']).not.toContain('<loc>');
    const launched = buildSite({ now: at('09:00'), fixtures, index: true });
    expect(launched.files['sitemap.xml']).toContain('<loc>https://hitmasterzk.com/today/</loc>');
    expect(launched.files['sitemap.xml']).not.toContain('/privacy/');
    expect(launched.files['_headers']).toContain('https://:project.pages.dev/*\n  X-Robots-Tag: noindex');
  });

  it('carries the reference line and helpline on every page, and no stream page', () => {
    for (const p of live.pages) { expect(p.html).toContain(VERBATIM.reference); expect(p.html).toContain(VERBATIM.helpline); }
    expect(Object.keys(live.files).some(f => /^(florida|georgia|texas)\//.test(f))).toBe(false);
    expect(live.pages[0].html).not.toMatch(/<a href="\/(florida|georgia|texas)\/"/);
  });

  it('has no Meta code, no client script, no secret; outbound links carry the UTM scheme', () => {
    for (const p of live.pages) {
      expect(p.html).not.toMatch(/connect\.facebook\.net|fbq\(|facebook-domain-verification/);
      expect(p.html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '')).not.toMatch(/<script/);
      expect(p.html).not.toMatch(/supabase|postgres|eyJhbGciOi/i);
    }
    expect(live.pages[0].html).toContain('utm_source=site&amp;utm_medium=home&amp;utm_campaign=join_free');
  });

  it('takes the Pro price and link from config only', () => {
    const pro = (r: typeof live) => r.pages.find(p => p.path === '/pro/')!.html;
    expect(pro(live)).toContain(PRO_PRICE_DISPLAY);
    expect(pro(empty)).not.toMatch(/\$\d/);
    expect(pro(empty)).not.toContain('subscribe_pro');
  });
});

describe('site copy law', () => {
  it('blocks the banned words and spares the game names', () => {
    const rules = (t: string) => lintText('/x/', 'body', t).map(f => f.rule);
    expect(rules('Win big today')).toContain('no-win');
    expect(rules('Our system predicts')).toEqual(expect.arrayContaining(['no-system', 'no-prediction']));
    expect(rules('The whole history of the game')).toContain('no-whole-history');
    expect(rules('Florida Pick 3 and Delaware Play 3 results')).toEqual([]);
    expect(lintText('/x/', 'h1', '143 matches in 30 days', { headline: true }).map(f => f.rule)).toContain('no-aggregate-count-headline');
  });
});
