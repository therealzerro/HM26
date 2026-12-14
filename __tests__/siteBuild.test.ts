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
// `boards` = what the HTML carries (design v2 shows the All-Day board only);
// `given` = what the release clock hands the generator at that instant.
const all = (now: Date) => {
  const r = buildSite({ now, fixtures });
  return {
    r,
    boards: new Set(r.pages.flatMap(p => boardsIn(p.html)).map(([s, d]) => `${s}:${d}`)),
    given: new Set(r.data.boards.map(b => `${b.scope}:${b.slate_date}`)),
  };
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
    const { r, boards, given } = all(at('08:00'));
    expect(r.findings).toEqual([]);
    expect(boards.has('allday:2026-12-13')).toBe(true);
    expect(given.has('midday:2026-12-13')).toBe(true);
    expect(given.has('evening:2026-12-12')).toBe(true);
    for (const b of ['allday:2026-12-14', 'midday:2026-12-14', 'evening:2026-12-14', 'evening:2026-12-13']) { expect(boards.has(b)).toBe(false); expect(given.has(b)).toBe(false); }
    expect([...boards].every(b => b.startsWith('allday:'))).toBe(true);
    for (const p of r.pages) expect(p.html).not.toMatch(/data-board="[a-z]+:2026-12-14"/);
  });

  it('8:44 AM ET is still before the All-Day release', () => {
    expect(all(at('08:44')).boards.has('allday:2026-12-14')).toBe(false);
  });

  it('8:50 AM ET: today\'s All-Day board and yesterday\'s Evening board; today\'s Midday and Evening held', () => {
    const { r, boards, given } = all(at('08:50'));
    expect(r.findings).toEqual([]);
    expect(boards.has('allday:2026-12-14')).toBe(true);
    expect(given.has('evening:2026-12-13')).toBe(true);
    for (const b of ['midday:2026-12-14', 'evening:2026-12-14']) { expect(boards.has(b)).toBe(false); expect(given.has(b)).toBe(false); }
  });

  it('4:35 PM ET: today\'s Midday board; today\'s Evening board still held', () => {
    const { r, boards, given } = all(at('16:35'));
    expect(r.findings).toEqual([]);
    expect(given.has('midday:2026-12-14')).toBe(true);
    expect(given.has('evening:2026-12-14')).toBe(false);
    expect(boards.has('evening:2026-12-14')).toBe(false);
  });

  it('a held board\'s digits are nowhere in the built files', () => {
    const { r } = all(at('08:00'));
    const raw = require(fixtures) as { boards: { slate_date: string; scope: string; posted_order: string }[] };
    const held = raw.boards.filter(b => b.slate_date === '2026-12-14').map(b => b.posted_order);
    const shown = new Set(raw.boards.filter(b => b.slate_date < '2026-12-14').map(b => b.posted_order));
    const tiles = r.pages.flatMap(p => [...p.html.matchAll(/aria-label="Signal (\d) (\d) (\d)/g)].map(m => m[1] + m[2] + m[3]));
    expect(tiles.length).toBeGreaterThan(6);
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
      // One own inline script (sticky bar + the grading motion) and the JSON-LD block; nothing else.
      expect(p.html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '').match(/<script[^>]*>/g)).toEqual(['<script data-hm>']);
      expect(p.html).not.toMatch(/<script[^>]+src=/);
      expect(p.html).not.toMatch(/supabase|postgres|eyJhbGciOi/i);
    }
    expect(live.pages[0].html).toContain('utm_source=site&amp;utm_medium=home&amp;utm_campaign=hero');
  });

  it('takes the Pro price and link from config only', () => {
    const pro = (r: typeof live) => r.pages.find(p => p.path === '/pro/')!.html;
    expect(pro(live)).toContain(PRO_PRICE_DISPLAY);
    expect(pro(empty)).not.toMatch(/\$\d/);
    expect(pro(empty)).not.toContain('See Pro on Facebook');
  });
});

describe('design v2', () => {
  const today = (now: Date, o: { empty?: boolean } = {}) => buildSite({ now, fixtures, ...o }).pages.find(x => x.path === '/today/')!.html;
  const stampOf = (html: string) => /<p class="stamp">([^<]*)<\/p>/.exec(html)?.[1];

  it('state A says the board shown is yesterday\'s and stamps it as graded', () => {
    expect(today(at('08:00'))).toContain("Today's board is published here at 8:45 AM Eastern. This is yesterday's board.");
    expect(stampOf(today(at('08:00')))).toBe('Board set 8:10 AM Eastern. Graded after the draws.');
  });

  it('the stamp is the board\'s own set time: identical across builds on the same day', () => {
    const stamps = ['08:50', '13:10', '20:40', '23:59'].map(t => stampOf(today(at(t))));
    expect(new Set(stamps).size).toBe(1);
    expect(stamps[0]).toBe("Board set 8:10 AM Eastern, before the day's draws.");
    expect(today(at('20:40'))).not.toMatch(/Published here \d/);
  });

  it('a board set after the first draw makes no "before" claim and is flagged in the summary', () => {
    const lateDay = new Date('2026-12-10T15:00:00-05:00');        // sample board of 12/10 was set 2:05 PM
    // At 3 PM that day the board is not graded yet; the sample marks every past day final, so unmark it.
    const raw = JSON.parse(require('fs').readFileSync(fixtures, 'utf8'));
    raw.days = raw.days.map((d: any) => d.slate_date === '2026-12-10' ? { ...d, graded_final: false } : d);
    const ungraded = join(require('os').tmpdir(), 'site_sample_ungraded_1210.json');
    require('fs').writeFileSync(ungraded, JSON.stringify(raw));
    const r = buildSite({ now: lateDay, fixtures: ungraded });
    // Once graded, the same late board carries the graded tail and still no "before" claim.
    expect(stampOf(buildSite({ now: lateDay, fixtures }).pages.find(x => x.path === '/today/')!.html)).toBe('Board set 2:05 PM Eastern. Graded after the draws.');
    expect(stampOf(r.pages.find(x => x.path === '/today/')!.html)).toBe('Board set 2:05 PM Eastern.');
    expect(r.flags).toEqual(['LATE BOARD: 2026-12-10 set 2:05 PM ET, not before the first draw']);
    expect(summaryLine(r)).toContain('LATE BOARD: 2026-12-10');
    expect(buildSite({ now: at('09:00'), fixtures }).flags).toEqual([]);
    // 9:52 AM is before the first draw; 9:53 AM is not.
    const edge = (iso: string) => require('../site/render').boardSetAt([{ slate_date: '2026-12-14', scope: 'allday', rank: 1, posted_order: '123', board_set_at: iso }]);
    expect(edge('2026-12-14T09:52:00-05:00')).toEqual({ clock: '9:52 AM', before: true });
    expect(edge('2026-12-14T09:53:00-05:00')).toEqual({ clock: '9:53 AM', before: false });
    expect(edge('2026-12-15T13:21:00-05:00')).toEqual({ clock: 'December 15, 2026, 1:21 PM', before: false });
    expect(edge(undefined as never)).toBeNull();
  });

  it('never marks a match by color alone, uses one button name, and stays under 60 KB', () => {
    const r = buildSite({ now: at('09:00'), fixtures, samples: true });
    expect(r.findings).toEqual([]);
    for (const p of r.pages) {
      expect(Buffer.byteLength(p.html)).toBeLessThan(60 * 1024);
      if (p.path === '/record/') expect((p.html.match(/<tr><th scope="row">/g) ?? []).length).toBe(30); // the full 30 lines, inside the budget
      for (const m of p.html.matchAll(/class="sig s-(straight|box)" role="img" aria-label="([^"]*)"/g)) {
        if (/^Signal/.test(m[2])) expect(m[2]).toMatch(new RegExp(`${m[1]} match in`));
      }
      for (const b of p.html.matchAll(/<a class="btn"[^>]*>([^<]*)<\/a>/g)) expect(b[1]).toBe('Join the free group on Facebook');
    }
    const samples = r.pages.filter(p => p.sample);
    expect(samples.map(p => p.path)).toEqual(['/florida/', expect.stringMatching(/^\/results\//), '/number/482/']);
    for (const p of samples) { expect(p.index).toBe(false); expect(p.html).toContain('SAMPLE'); }
    expect(buildSite({ now: at('09:00'), fixtures }).pages.some(p => p.sample)).toBe(false);
  });
});

describe('two doors (MKT-108 6.1 / 6.2)', () => {
  const r = buildSite({ now: at('09:00'), fixtures });
  const page = (path: string) => r.pages.find(x => x.path === path)!.html;
  it('free: both doors, Facebook live, the site door not a link while accounts are frozen', () => {
    const h = page('/free/');
    expect(h).toContain("<h1>Get tomorrow&#39;s numbers free</h1>".replace('&#39;', "'"));
    expect(h).toMatch(/<span class="btn door soon" role="link" aria-disabled="true">Create a free account<small>Opening soon<\/small><\/span>/);
    expect(h).toMatch(/<a class="btn" data-hero-btn href="https:\/\/www\.facebook\.com\/groups\/[^"]*utm_campaign=doors" rel="noopener">Join the free group on Facebook<\/a>/);
    expect(h).toContain('Same six numbers either way, posted before the draw.');
    expect(h).not.toMatch(/<a [^>]*>Create a free account/);
  });
  it('pro: both doors, price from config, required lines, no crypto link yet', () => {
    const h = page('/pro/');
    expect(h).toContain('<h1>Pro: all three boards before the draws</h1>');
    expect(h).toContain('Midday, Evening and All-Day. $4.99/mo.');
    expect(h).toMatch(/<span class="btn pro soon"[^>]*>Go Pro on the site \(pay with crypto\)<small>Opening soon/);
    expect(h).toMatch(/<a class="btn pro" href="https:\/\/www\.facebook\.com\/HitMasterapp\/subscribe\/[^"]*" rel="noopener">Go Pro on Facebook \(pay by card\)<\/a>/);
    expect(h).toContain('Pro is the same on both. Pick the way you like to pay.');
    expect(h).toContain('HitMaster does not claim its numbers are more likely to draw than any other combination.');
    expect(h).toContain('18 and over. Not affiliated with any state lottery.');
    expect(h).not.toMatch(/<a [^>]*>Go Pro on the site/);
  });
  it('the lint spares only the approved pay line, not the word', () => {
    const { lintText } = require('../site/lint');
    const rules = (t: string) => lintText('/x/', 'body', t).map((f: any) => f.rule);
    expect(rules('Pick the way you like to pay.')).not.toContain('no-pick');
    expect(rules('Pick the numbers you like.')).toContain('no-pick');
    expect(rules("Today's picks")).toContain('no-pick');
  });
  it('every page still has exactly one h1 and lints clean', () => {
    expect(r.findings).toEqual([]);
    for (const p of ['/free/', '/pro/']) expect((page(p).match(/<h1/g) ?? []).length).toBe(1);
  });
});

describe('Pro Brief on /pro/ (released days only)', () => {
  const { briefDays } = require('../site/build');
  const png = join(require('os').tmpdir(), 'site_test_brief.png');
  require('fs').writeFileSync(png, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const pro = (o: any) => buildSite({ fixtures, ...o }).pages.find((x: any) => x.path === '/pro/')!.html;
  it('a day qualifies only after its Evening board is released (8:30 AM ET the next day)', () => {
    expect(briefDays(new Date('2026-12-13T08:29:00-05:00'))[0]).toBe('2026-12-11');
    expect(briefDays(new Date('2026-12-13T08:30:00-05:00'))[0]).toBe('2026-12-12');
    expect(briefDays(new Date('2026-12-13T23:59:00-05:00'))).not.toContain('2026-12-13');
  });
  it('shows the block with the caption and alt text, serving the site\'s own copy', () => {
    const r = buildSite({ now: at('09:00'), fixtures, proBrief: { date: '2026-12-13', file: png } });
    const h = r.pages.find(x => x.path === '/pro/')!.html;
    expect(h).toContain('<h2>What members got yesterday</h2>');
    expect(h).toContain("Yesterday's Pro Brief. Members had these boards before the draws.");
    expect(h).toContain("alt=\"Pro Brief for December 13, 2026: Midday, Evening and All-Day boards with the previous day's graded matches.\"");
    expect(h).toContain('src="/img/pro-brief-2026-12-13.png"');
    expect(h).not.toContain('supabase');
    expect(r.assets['img/pro-brief-2026-12-13.png']).toBe(png);
    expect(r.findings).toEqual([]);
  });
  it('an older released brief is dated, not called yesterday\'s', () => {
    const h = pro({ now: at('09:00'), proBrief: { date: '2026-12-10', file: png } });
    expect(h).toContain('The Pro Brief for December 10, 2026. Members had these boards before the draws.');
    expect(h).not.toContain("Yesterday's Pro Brief");
  });
  it('refuses a brief whose boards are not all released, and omits the block when there is none', () => {
    const early = new Date('2026-12-13T08:00:00-05:00');
    const r = buildSite({ now: early, fixtures, proBrief: { date: '2026-12-12', file: png } });
    expect(r.pages.find(x => x.path === '/pro/')!.html).not.toContain('What members got yesterday');
    expect(Object.keys(r.assets).some(k => k.startsWith('img/'))).toBe(false);
    expect(pro({ now: at('09:00'), proBrief: { date: '2026-12-14', file: png } })).not.toContain('pro-brief');
    expect(pro({ now: at('09:00') })).not.toContain('What members got yesterday');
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
