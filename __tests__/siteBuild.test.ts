/**
 * MKT-107 — the search-site build.
 *  - E2 / R3: the release clock, at three times of day. A board must never be
 *    in the HTML of any page before its release time.
 *  - The copy law passes on every page, with sample rows and with none.
 *  - Nothing of Meta's, no client script, no secret, noindex until launch.
 */
import { LADDER } from '@/constants/ladder';
import { join } from 'node:path';
import { DRAW_TIMES } from '@/site/drawTimes';
import { PRO_PRICE_DISPLAY } from '../constants/proOffer';
import { boardsIn, buildSite, summaryLine } from '../site/build';
import { isReleased, releaseInstant } from '../site/data';
import { lintText, VERBATIM } from '../site/lint';

// MKT-109: the email box is drawn only when the build is handed a bot-check key. The suite runs with one; one test below runs without.
process.env.SITE_TURNSTILE_SITE_KEY = 'test-site-key-0000000000'; // 24 characters, as a real site key is (build guard C4)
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
      expect(r.pages.map(p => p.path).sort()).toEqual(['/', '/404.html', '/about/', '/free/', '/how-it-works/', '/how-we-grade/', '/privacy/', '/pro/', '/record/', '/terms/', '/today/']);
    }
    expect(empty.pages.flatMap(p => boardsIn(p.html))).toEqual([]);
    expect(summaryLine(empty)).toMatch(/no rows/);
  });

  it('is noindex until launch and never indexes the pages.dev address', () => {
    for (const p of live.pages) { expect(p.index).toBe(false); expect(p.html).toContain('<meta name="robots" content="noindex">'); }
    expect(live.files['_headers']).toMatch(/\/\*\n[\s\S]*X-Robots-Tag: noindex/);
    expect(live.files['sitemap.xml']).not.toContain('<loc>');
    const launched = buildSite({ now: at('09:00'), fixtures, index: true });
    expect(launched.files['sitemap.xml']).toContain('<sitemap><loc>https://hitmasterzk.com/sitemap-pages.xml</loc>');
    expect(launched.files['sitemap-pages.xml']).toContain('<loc>https://hitmasterzk.com/today/</loc>');
    expect(Object.keys(launched.files).filter(f => f.startsWith('sitemap')).map(f => launched.files[f]).join('')).not.toContain('/privacy/');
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
      // SEO-2 step 1: and, on a page that carries a card, a form or a video, the one shared file of our own.
      expect(p.html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '').match(/<script[^>]*>/g)!.filter(s => !/^<script defer src="\/hm\.js\?v=[0-9a-f]{8}">$/.test(s))).toEqual(['<script data-hm>']);
      expect(p.html).not.toMatch(/<script[^>]+src="(?!\/hm\.js\?v=)/);
      // MKT-109: the email box's form target is the one address of ours a page may carry (no key travels with it).
      expect(p.html.split('https://tgagarhwqbdcwoqhpapi.supabase.co/functions/v1/web-lead').join('').split('https://tgagarhwqbdcwoqhpapi.supabase.co/functions/v1/site-board').join('')).not.toMatch(/supabase|postgres|eyJhbGciOi/i);
    }
    expect(live.pages[0].html).toContain('utm_source=site&amp;utm_medium=home&amp;utm_campaign=door2');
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
  const stampOf = (html: string) => /<p class="stamp" data-stamp>([^<]*)<\/p>/.exec(html)?.[1];

  it('state A says the board shown is yesterday\'s and stamps it as graded', () => {
    expect(today(at('08:00'))).toContain("Today's board posts at 8:45 AM Eastern.");
    expect(today(at('08:00'))).toContain("Yesterday's board, graded");
    expect(stampOf(today(at('08:00')))).toBe('Set 8:10 AM Eastern. Graded after the draws.');
  });

  it('the stamp is the board\'s own set time: identical across builds on the same day', () => {
    const stamps = ['08:50', '13:10', '20:40', '23:59'].map(t => stampOf(today(at(t))));
    expect(new Set(stamps).size).toBe(1);
    expect(stamps[0]).toBe("Set 8:10 AM Eastern, before the day's draws.");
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
    expect(stampOf(buildSite({ now: lateDay, fixtures }).pages.find(x => x.path === '/today/')!.html)).toBe('Graded after the draws.');
    expect(r.pages.find(x => x.path === '/today/')!.html.split('data-card')[1].split('</section>')[0]).not.toContain('2:05 PM');   // no time is said of a late board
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
      // MKT-111: the last 7 days in full; the rest of the 45 as compact lines behind the member row, inside the budget.
      if (p.path === '/record/') { expect((p.html.match(/<tr><th scope="row">/g) ?? []).length).toBe(7); expect((p.html.match(/<div class="cday"/g) ?? []).length).toBe(27); }
      for (const m of p.html.matchAll(/class="tl (st|bx)" role="img" aria-label="([^"]*)"/g)) expect(m[2]).toMatch(new RegExp(`${m[1] === 'st' ? 'straight' : 'box'} match in`));
      for (const m of p.html.matchAll(/class="sig s-(straight|box)" role="img" aria-label="([^"]*)"/g)) {
        if (/^Signal/.test(m[2])) expect(m[2]).toMatch(new RegExp(`${m[1]} match in`));
      }
      for (const b of p.html.matchAll(/<a class="btn"[^>]*>([^<]*)<\/a>/g)) expect(["Join the free group on Facebook", 'Open all six, free', 'Open them', 'Log in to the web app', 'Log in free. Your six stay open.', "See today's six free", 'Get Pro: pay by card through Facebook', "Get tomorrow's board before the draw"]).toContain(b[1]);
    }
    const samples = r.pages.filter(p => p.sample);
    expect(samples.map(p => p.path)).toEqual(['/florida/', expect.stringMatching(/^\/results\//), '/number/482/', '/minnesota/', '/tri-state/', '/connecticut/', expect.stringMatching(/^\/florida\/\d{4}-\d\d\/$/)]);
    for (const p of samples) { expect(p.index).toBe(false); expect(p.html).toContain('SAMPLE'); }
    expect(buildSite({ now: at('09:00'), fixtures }).pages.some(p => p.sample)).toBe(false);
  });
});

describe('stamp: before the earliest bet cutoff (operator list, 12/13)', () => {
  const { beforeLimit, boardSetAt } = require('../site/render');
  const cut = [{ cutoff_et: '09:48:00', no_sunday: true }, { cutoff_et: '10:30', no_sunday: true }, { cutoff_et: '12:00', no_sunday: false }, { cutoff_et: '22:42', no_sunday: true }];
  const row = (date: string, iso: string) => [{ slate_date: date, scope: 'allday', rank: 1, posted_order: '123', board_set_at: iso }];
  it('Monday to Saturday the limit is 9:48 AM; Sunday skips the no-Sunday draws', () => {
    expect(beforeLimit('2026-12-14', cut)).toBe(9 * 60 + 48);   // Monday
    expect(beforeLimit('2026-12-13', cut)).toBe(12 * 60);       // Sunday
    expect(beforeLimit('2026-12-14')).toBe(9 * 60 + 53);        // no table yet: the older first-draw time
    expect(beforeLimit('2026-12-14', [])).toBe(9 * 60 + 53);
  });
  it('9:47 is before, 9:48 is not; on Sunday 11:59 is before', () => {
    expect(boardSetAt(row('2026-12-14', '2026-12-14T09:47:00-05:00'), cut).before).toBe(true);
    expect(boardSetAt(row('2026-12-14', '2026-12-14T09:48:00-05:00'), cut).before).toBe(false);
    expect(boardSetAt(row('2026-12-14', '2026-12-14T09:50:00-05:00')).before).toBe(true);   // old rule, no table
    expect(boardSetAt(row('2026-12-13', '2026-12-13T11:59:00-05:00'), cut).before).toBe(true);
    expect(boardSetAt(row('2026-12-13', '2026-12-13T12:00:00-05:00'), cut).before).toBe(false);
  });
  it('no cutoff time is ever printed on a page', () => {
    const h = buildSite({ now: at('09:00'), fixtures }).pages.map(p => p.html).join('');
    expect(h).not.toMatch(/cutoff|9:48|last chance/i);
  });
});

describe('home first screen (docs/mkt107_first_screen.md)', () => {
  const { proofLine } = require('../site/render');
  const home = (now: Date, f = fixtures) => buildSite({ now, fixtures: f }).pages.find(x => x.path === '/')!.html;
  const text = (h: string) => h.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ');
  const variant = (name: string, edit: (raw: any) => void) => {
    const raw = JSON.parse(require('fs').readFileSync(fixtures, 'utf8')); edit(raw);
    const f = join(require('os').tmpdir(), `site_sample_${name}.json`); require('fs').writeFileSync(f, JSON.stringify(raw)); return f;
  };
  // MKT-111 (Ledger 2026-12-15): first screen v3 — h1, sub, the board card, its stamp, the field and the gold button.
  it('carries the h1, sub, board card, stamp, field and gold button, in that order', () => {
    const h = home(at('09:00'));
    expect(h).toContain("<title>Today's 6 Pick 3 numbers, free before the draw | HitMaster ZK6</title>".replace("'", '&#39;').replace('&#39;', "'"));
    // WELCOME-2 (Ledger 2026-12-16): headline, what the engine does, two doors, the proof; then today's board with its field.
    const order = ['<h1>Six numbers a day for Pick 3 in 42 states and provinces.</h1>', 'Each morning the ZK6 engine scores every three-digit combination against the draws from 42 states and provinces, then posts six of the top scores. Free.',
      "data-open>See today's six free</a>", '>Log in free</a>', 'Every match and every miss is on the record.', '<main', '<h2 id="board">', '<section class="bc"', 'class="stamp"', "5 of today's 6 are covered", '>Open them</a>', '>Email address</label>', '>Open all six, free</button>', 'or join the free group on Facebook', 'No password. No card.']
      .map(x => h.indexOf(x));
    expect(order.every(i => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect((h.match(/<h1/g) ?? []).length).toBe(1);
    expect(h).toMatch(/<div class="sticky" hidden><a class="btn app" href="https:\/\/app\.hitmasterzk\.com\/sign-in">Log in free<\/a><a class="tb" href="https:\/\/www\.facebook\.com\/groups\/[^"]*" rel="noopener">Join the free group on Facebook<\/a><\/div>/);
    expect(h).toContain('<html lang="en" data-st="b">');
  });
  it('before 8:45 (state A) says when the board posts and shows yesterday\'s graded board, all six, with the field', () => {
    const h = home(at('08:00'));
    expect(h).toContain("Today's board posts at 8:45 AM Eastern.");
    expect(h).toContain("Yesterday's board, graded");
    expect(h).toContain('data-st="a"');
    expect(h).toContain('data-board="allday:2026-12-13"');
    expect(h).not.toContain('data-board="allday:2026-12-14"');
    expect(h).not.toContain('No board was posted today.');
    expect((h.match(/<form/g) ?? []).length).toBe(1);
    const card = /<section class="bc"[\s\S]*?<\/section>/.exec(h)![0];
    expect((card.match(/class="tl[^"]*" role="img"/g) ?? []).length).toBe(6);   // graded: open to everyone
    expect(card).toContain('<template><div class="tl cv">');                     // what the page script copies for a covered tile
  });
  it('a missed run (state E) says so and shows no board in the card, never a made-up one', () => {
    const f = variant('missed', raw => { raw.boards = raw.boards.filter((b: any) => b.slate_date !== '2026-12-14'); });
    const h = home(at('13:00'), f);
    const card = /<section class="bc"[\s\S]*?<\/section>/.exec(h)![0];
    expect(card).toContain('No board was posted today.');
    expect(card).toContain('data-st="e"');
    expect(card).toContain('<div class="tiles" data-tiles></div>');
    expect(card).not.toMatch(/<b>\d{3}<\/b>/);
    expect(h).not.toContain('data-board="allday:2026-12-14"');
  });
  it('state A with an older board names its date, never "Yesterday\'s" (Ledger 12/15 2:57 PM); "Unsubscribe any time." is said once', () => {
    const f = variant('gap', raw => { raw.days = raw.days.map((d: any) => d.slate_date === '2026-12-13' ? { ...d, graded_final: false } : d); });
    const h = home(at('08:00'), f);
    expect(h).toContain('The board for Dec 12, graded');
    expect(h).not.toContain("Yesterday's board, graded");
    expect(h).toContain('data-board="allday:2026-12-12"');
    expect(text(home(at('09:00'))).split('Unsubscribe any time.').length - 1).toBe(1);
  });
  it('graded (state D): all six open to everyone with their marks; the stamp says graded after the draws', () => {
    const f = variant('graded', raw => { raw.days = raw.days.map((d: any) => d.slate_date === '2026-12-14' ? { ...d, graded_final: true } : d);
      if (!raw.days.some((d: any) => d.slate_date === '2026-12-14' && d.scope === 'allday')) raw.days.push({ slate_date: '2026-12-14', scope: 'allday', midday_rows: 30, evening_rows: 40, graded_final: true }); });
    const h = home(at('23:30'), f);
    expect(h).toMatch(/class="stamp" data-stamp>Set [^<]* Eastern\. Graded after the draws\./);
    const card = /<section class="bc"[\s\S]*?<\/section>/.exec(h)![0];
    expect(card).toContain('data-st="d"');
    expect((card.match(/class="tl[^"]*" role="img"/g) ?? []).length).toBe(6);
    expect(card).not.toContain('tl cv');
    expect((card.match(/<u>(|STRAIGHT MATCH|BOX MATCH)<\/u>/g) ?? []).length).toBe(6);
  });
  it('proof line: one match, straight preferred, real date word, no count or rate, links to the record', () => {
    const raw = JSON.parse(require('fs').readFileSync(fixtures, 'utf8'));
    const mk = (matches: any[], today: string) => proofLine({ today, data: { ...raw, matches } } as any);
    const day = '2026-12-13';
    const box = { slate_date: day, scope: 'allday', rank: 1, posted_order: '326', jurisdiction: 'FL', session: 'midday', match_type: 'box' };
    const straight = { ...box, rank: 4, posted_order: '482', jurisdiction: 'GA', session: 'evening', match_type: 'straight' };
    expect(mk([box, straight], '2026-12-14')).toBe('<a class="proof" href="/record/">Yesterday: 482 drew straight in Georgia Evening.</a>');
    expect(mk([box], '2026-12-14')).toBe('<a class="proof" href="/record/">Yesterday: 326 drew in any order in Florida Midday.</a>');
    expect(mk([], '2026-12-14')).toBe('<a class="proof" href="/record/">Yesterday&#39;s board is graded on the record.</a>'.replace('&#39;', "'"));
    // not yesterday: the real date, never the word
    const older = raw.days.map((d: any) => d.slate_date === '2026-12-14' ? { ...d, graded_final: false } : d);
    const line = proofLine({ today: '2026-12-15', data: { ...raw, days: older, matches: [box] } } as any);
    expect(line).toContain('On Dec 13: 326 drew in any order in Florida Midday.');
    for (const l of [mk([box, straight], '2026-12-14'), mk([], '2026-12-14'), line]) {
      const t = text(l).replace(/\b\d{3}\b/, '').replace(/Dec \d+/, '');
      expect(t).not.toMatch(/\d|%|\bof\b|percent|rate|total/i);
    }
  });
  it('the web app has its address (operator, 2026-12-15): "Log in" in the header, never "sign in"; carries the one field under the board card', () => {
    const h = home(at('09:00'));
    expect(h).toContain(`<a class="t" href="${require('../site/config').SITE.siteDoors.freeAccountUrl}">Log in</a></header>`);
    expect(text(h)).not.toMatch(/sign in|sign up|password\b(?!\.)/i);
    expect((h.match(/<form/g) ?? []).length).toBe(1);
    expect((h.match(/<input/g) ?? []).length).toBe(1);
    expect(h.indexOf('data-lead="site_home"')).toBeGreaterThan(h.indexOf('class="bcard"'));
    expect(h.indexOf('data-lead="site_home"')).toBeGreaterThan(h.indexOf('<h2 id="board">'));
    expect(h).not.toContain('Opening soon');
  });
  it('WELCOME-2: the steps, the standing line, Free and Pro side by side, the price in the Pro blocks only', () => {
    const h = home(at('09:00')), t = text(h);
    const price = JSON.parse(require('fs').readFileSync(fixtures, 'utf8')).config.pro_price_display;
    for (const line of ['Reads every draw.', 'Results from every daily game we follow go in each day.', 'Scores every combination.', 'Posts six, then grades them.', 'straight match, any-order match, or no match.',
      'It is an entry on the record, not a prediction.', "Today's All-Day six at 8:45 AM Eastern", 'Results for every state, and the graded record', 'Your whole log, every play you logged', 'Search every state, the full history', 'All three boards at 8:30 AM Eastern, and the Triple Board Signal', 'Get Pro: pay by card through Facebook', 'See what Pro includes']) expect(t).toContain(line);
    expect(t).not.toMatch(/daily games in|draws on record since/);   // not every game has results here: the figures are left out, never typed
    expect(h).not.toContain('$0');
    expect(t.split(price).length - 1).toBe(2);   // the plans, and the covered Pro boards after the email
    expect(h).toContain('See the last 7 days on the record');
    expect(h).not.toContain('Find your state');  // waits for all 39
  });
  it('WELCOME-2: the proof strip is the newest straight matches of on-time boards, each opening that day\'s whole board; under 3 = yesterday\'s board', () => {
    const { straightRows, PLACES } = require('../site/render');
    expect(PLACES).toBe(42);
    const mk = (n: number, late: string[] = []) => variant(`strip${n}${late.length}`, raw => {
      const days = [1, 2, 3, 4, 5, 6, 40].map(k => new Date(Date.UTC(2026, 11, 14 - k)).toISOString().slice(0, 10));
      raw.boards = raw.boards.filter((b: any) => b.slate_date === '2026-12-14'); raw.matches = []; raw.days = raw.days.filter((d: any) => d.slate_date === '2026-12-14');
      days.forEach((d, i) => {
        for (let k = 1; k <= 6; k++) raw.boards.push({ slate_date: d, scope: 'allday', rank: k, posted_order: `${i}${k}${(i + k) % 10}`, board_set_at: `${d}T${late.includes(d) ? '22' : '11'}:00:00Z` });
        raw.days.push({ slate_date: d, scope: 'allday', midday_rows: 1, evening_rows: 1, graded_final: true });
        if (i < n || d < '2026-11-14') raw.matches.push({ slate_date: d, scope: 'allday', rank: 2, posted_order: `${i}2${(i + 2) % 10}`, jurisdiction: 'FL', session: 'evening', match_type: 'straight' });
        raw.matches.push({ slate_date: d, scope: 'allday', rank: 3, posted_order: `${i}3${(i + 3) % 10}`, jurisdiction: 'GA', session: 'evening', match_type: 'box' });
      });
    });
    const strip = (h: string) => h.slice(h.indexOf('class="first w2"'), h.indexOf('<main'));
    const six = strip(home(at('09:00'), mk(6)));
    const rows = [...six.matchAll(/<details class="pm">([\s\S]*?)<\/details>/g)].map(m => m[1]);
    expect(rows).toHaveLength(5);                                                            // the 5 newest of 6
    expect(rows.map(r => /<small>([^,]*),/.exec(r)![1])).toEqual(['Dec 13', 'Dec 12', 'Dec 11', 'Dec 10', 'Dec 9']);
    for (const r of rows) {
      expect((r.match(/<div class="tl/g) ?? []).length).toBe(6);                             // the whole board, misses included
      expect(r).toMatch(/Florida Evening<\/b><small>Dec \d+, on that morning's board/);
      expect(r).not.toMatch(/No match<\/u>/); expect((r.match(/class="tl ms"/g) ?? []).length).toBe(4);   // a miss: its number, no words
    }
    expect(text(six.replace(/<div class="bcard">[\s\S]*?<\/details>/g, ''))).not.toMatch(/\d+ of \d+|\d+ (straight )?match(es)?\b|%/i);             // never a total or a rate
    // a board set after the day's first draw is not in the strip; nothing older than 30 days is
    const late = strip(home(at('09:00'), mk(6, ['2026-12-13'])));
    expect(late).not.toContain('<small>Dec 13,'); expect(late).not.toContain('<small>Nov 4,');
    const two = strip(home(at('09:00'), mk(2)));
    expect(two).not.toContain('Recent straight matches'); expect(two).toContain("<h2>Yesterday's board, graded</h2>");
    expect((two.match(/<div class="tl/g) ?? []).length).toBe(6);
    expect(straightRows).toBeInstanceOf(Function);
  });
});

describe('two doors (MKT-108 6.1 / 6.2)', () => {
  const r = buildSite({ now: at('09:00'), fixtures });
  const page = (path: string) => r.pages.find(x => x.path === path)!.html;
  it('free: both doors, Facebook live, the site door not a link while accounts are frozen', () => {
    const h = page('/free/');
    expect(h).toContain("<h1>Get tomorrow&#39;s numbers free</h1>".replace('&#39;', "'"));
    // MKT-109: until accounts open, the email box stands where "Create a free account — Opening soon" stood.
    expect(h).not.toContain('Create a free account');
    expect(h).toContain('data-lead="site_free"');
    expect(h).toMatch(/<a href="https:\/\/www\.facebook\.com\/groups\/[^"]*utm_campaign=door2" rel="noopener">or join the free group on Facebook<\/a>/);
    expect(h).toContain('Same six numbers either way.');
    expect(h).not.toMatch(/<a [^>]*>Create a free account/);
  });
  it('pro (CTA-2 item 1; was the copy of 12/14): H1, price from config, the pay door, comparison in the ladder\'s order, sections in order, no crypto link yet', () => {
    const h = page('/pro/');
    const t = h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(h).toContain('<title>HitMaster ZK6 Pro: your log, your numbers, every state</title>');
    expect(h).toContain('<h1>Keep your log. Track your numbers. Search every state.</h1>');
    const price = JSON.parse(require('fs').readFileSync(fixtures, 'utf8')).config.pro_price_display; // from config, never typed here
    expect(t).toContain(`Pro keeps every play you log, shows you when a number you track is drawn, and searches the full history. All three boards at 8:30 AM Eastern come with it. ${price}.`);
    // PAY-2: one main button (card, through Facebook) + its line + the roster line; the crypto link is not drawn while payments are off
    expect(h).toMatch(/<a class="btn" data-pro href="https:\/\/www\.facebook\.com\/HitMasterapp\/subscribe\/[^"]*" rel="noopener">Get Pro: pay by card through Facebook<\/a>\n<p class="note small">Card payments are handled by Facebook\.<\/p>/);
    expect(h).toContain('Already subscribed on Facebook? Pro turns on when you sign in with the same email.');
    expect(h).not.toMatch(/pay with crypto|Opening soon|Pick the way you like to pay|On the site: a prepaid pass/);
    const order = ['Free and Pro, side by side', 'What Pro keeps for you', 'The two boards you see covered', 'A Pro morning', 'What Pro does not change', 'Graded in the open', 'What it costs'].map(x => h.indexOf(`<h2>${x}</h2>`));
    expect(order.every(i => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // the comparison: eight rows, Free then Pro in each; the member's own records first, every limit from the ladder
    expect((h.match(/<div class="cmp-r">/g) ?? []).length).toBe(8);
    expect([...h.matchAll(/<div class="cmp-r"><h3>([^<]*)/g)].map(m => m[1]).slice(0, 4)).toEqual(['Your log', 'Tracked numbers', 'Search by number', 'Boards you can read']);
    expect(t).toContain(`Your log Free The last ${LADDER.logDays} days. Older plays are kept. Pro Every play you logged`);
    expect(t).toContain(`Tracked numbers Free ${LADDER.trackedFree}, in your own state Pro Up to ${LADDER.trackedPro}, in any state or every state`);
    expect(t).toContain('Midday board Free Covered until 4:30 PM Eastern, after its draws Pro Open at 8:30 AM');
    expect(t).toContain('Evening board Free Covered until 8:30 AM the next day Pro Open at 8:30 AM');
    expect(t).toContain('It does not change how likely any combination is to draw. Every combination is equally likely on every draw.');
    expect(t).toContain('No ranking makes any combination more likely.');
    expect(t).not.toContain('is not counted for that draw');   // untrue since 2026-12-16: late boards count
    expect(h).toContain('<a href="/record/">See the record</a>');
    expect(t).not.toContain('On the site: a prepaid pass');   // PAY-2: the crypto way is not shown until payments are live
    expect(h).toContain('<a href="/free/">New here? Start with the free group.</a>');
  });
  it('pro: no match counts, no delivery promise, no old tier names; one filled button, the Pro week while it is offered', () => {
    const h = page('/pro/');
    // MKT-111: the footer band now carries the definition paragraph (a whitelisted block that says what a signal is NOT); it is set aside here as the build's own check does.
    const t = h.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').split(VERBATIM.definition).join(' ');
    expect(t).not.toMatch(/every morning|never miss|without fail|optimal|\bbest\b|guarantee|\bwin|system|secret|predict/i);
    expect(t).not.toMatch(/\d+ (of \d+ )?(match|matches|matched)\b|\d+%/i);
    expect(t).not.toMatch(/Seeker|Oracle|Mystic/);
    expect(h).not.toMatch(/Signal Check|Opening with the member app|data-app-items/i);
    // CTA-2 item 5: while the offer window is open the Pro week is the one filled button and paying is the text link; closed, paying is the button
    const open = buildSite({ fixtures, proWeek: { open: true, ends_at: null } }).pages.find((x: any) => x.path === '/pro/')!.html;
    expect([...open.matchAll(/class="btn"[^>]*>([^<]*)</g)].map(m => m[1])).toEqual(['Get 7 days of Pro free']);
    expect(open).toContain('No card, nothing to cancel.');
    expect([...h.matchAll(/class="btn"[^>]*>([^<]*)</g)].map(m => m[1])).toEqual(['Get Pro: pay by card through Facebook']);
    // 18 and 6 are counts of numbers posted, never of matches
    for (const m of t.matchAll(/\b(18|6)\b[^.]{0,40}/g)) expect(m[0]).not.toMatch(/match/i);
    const { lintPage, lintText } = require('../site/lint');
    expect(lintPage('/pro/', h)).toEqual([]);
    expect(lintPage('/pro/', h.replace('A Pro morning', 'Every morning in Pro')).map((f: any) => f.rule)).toContain('pro-page-word');
    for (const name of ['Seeker', 'Oracle+', 'Mystic']) expect(lintText('/x/', 'body', `You are ${name} now.`).map((f: any) => f.rule)).toContain('no-old-tier-name');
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
    expect(h).toContain('<h2>What members got on Dec 13</h2>');
    expect(h).not.toContain('What members got yesterday');
    expect(h).toContain("Yesterday's Pro Brief. Members had these boards before the draws.");
    expect(h).toContain("alt=\"Pro Brief for December 13, 2026: Midday, Evening and All-Day boards with the previous day's graded matches.\"");
    expect(h).toContain('src="/img/pro-brief-2026-12-13.png"');
    expect(h).not.toContain('supabase');
    expect(r.assets['img/pro-brief-2026-12-13.png']).toBe(png);
    expect(r.findings).toEqual([]);
  });
  it('an older released brief is dated, not called yesterday\'s', () => {
    const h = pro({ now: at('09:00'), proBrief: { date: '2026-12-09', file: png } });
    expect(h).toContain('The Pro Brief for December 9, 2026. Members had these boards before the draws.');
    expect(h).not.toContain("Yesterday's Pro Brief");
    expect(h).toContain('<h2>What members got on Dec 9</h2>');
    // Dec 10's boards were set 2:05 PM in the sample: the page may not say members had them before the draws.
    expect(pro({ now: at('09:00'), proBrief: { date: '2026-12-10', file: png } })).not.toContain('What members got on');
  });
  it('a brief seven days old still shows; one more than seven days old hides the block', () => {
    expect(pro({ now: at('09:00'), proBrief: { date: '2026-12-07', file: png } })).toContain('<h2>What members got on Dec 7</h2>');
    const old = buildSite({ now: at('09:00'), fixtures, proBrief: { date: '2026-12-06', file: png } });
    expect(old.pages.find(x => x.path === '/pro/')!.html).not.toContain('What members got on');
    expect(Object.keys(old.assets).some(k => k.startsWith('img/'))).toBe(false);
  });
  it('refuses a brief whose boards are not all released, and omits the block when there is none', () => {
    const early = new Date('2026-12-13T08:00:00-05:00');
    const r = buildSite({ now: early, fixtures, proBrief: { date: '2026-12-12', file: png } });
    expect(r.pages.find(x => x.path === '/pro/')!.html).not.toContain('What members got on');
    expect(Object.keys(r.assets).some(k => k.startsWith('img/'))).toBe(false);
    expect(pro({ now: at('09:00'), proBrief: { date: '2026-12-14', file: png } })).not.toContain('pro-brief');
    expect(pro({ now: at('09:00') })).not.toContain('What members got on');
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
  it('a date is spared only when no match word follows it (LAUNCH-1 section 0)', () => {
    const blocked = (t: string) => lintText('/x/', 'h1', t, { headline: true }).some(f => f.rule === 'no-aggregate-count-headline');
    for (const t of ['12/12 results', 'Dec 12 results', 'December 12, 2026', '2026-12-12 board']) expect(`${t}: ${blocked(t)}`).toBe(`${t}: false`);
    for (const t of ['6/6 verified', '12/18 matched', '14/29 verified', '9 of 12 matched', '12 verified', '12/12 board: 4 matches', 'Dec 12: 3 verified', '12/12 Verified Results', 'Dec 12 verified results']) expect(`${t}: ${blocked(t)}`).toBe(`${t}: true`);
  });
});


describe('stream pages with statistics (ruling 12/13 + Ledger 12/14)', () => {
  const fs = require('fs'); const os = require('os'); const path = require('path');
  const { count, NOT_ENOUGH } = require('../site/stats');
  const { STREAMS } = require('../site/streams');
  const { maxFor } = require('../lib/resultGuard');
  // Deterministic rows for every stream: 120 days back from 2026-12-13, honouring each stream's real shape.
  function withResults(days = 120, only?: string[]) {
    const raw = JSON.parse(fs.readFileSync(fixtures, 'utf8'));
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const results: any[] = [];
    for (const st of STREAMS) {
      if (only && !only.includes(st.code)) continue;
      for (let i = 0; i < days; i++) {
        const date = new Date(Date.UTC(2026, 11, 13) - i * 86400000).toISOString().slice(0, 10);
        for (const session of st.sessions) for (let n = 1; n <= maxFor(st.code, session); n++) {
          results.push({ jurisdiction: st.code, game: st.game, date_et: date, session, result_digits: String(Math.floor(rnd() * 1000)).padStart(3, '0'), comboset_sorted: '', checked: false, draw_no: n });
        }
      }
    }
    raw.results = results;
    raw.streams = STREAMS.map((st: any) => ({ jurisdiction: st.code, checked_through: st.code === 'NY' ? '2026-12-01' : null, last_import_at: '2026-12-13T21:18:00Z' }));
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'site-')), 'f.json');
    fs.writeFileSync(f, JSON.stringify(raw));
    return f;
  }
  const built = buildSite({ now: at('12:00'), fixtures: withResults() });
  const page = (p: string) => built.pages.find(x => x.path === p)!.html;
  const text = (h: string) => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  describe('state pages keyed to how each state searches (Ledger 2026-12-15 5:12 PM)', () => {
    const { NAMING, NAMING_NOT_CONFIRMED, drawName } = require('../site/streams');
    const { streamTitle, streamDescription, streamMonthTitle } = require('../site/render');
    const { lintPage } = require('../site/lint');
    const by = (c: string) => STREAMS.find((x: { code: string }) => x.code === c);
    it('39 streams; every one is either named from its lottery\'s own site or listed as not confirmed', () => {
      expect(STREAMS).toHaveLength(39);
      expect(Object.keys(NAMING).length + NAMING_NOT_CONFIRMED.length).toBe(39);
      for (const s of STREAMS) expect(`${s.code}: ${!!s.naming !== NAMING_NOT_CONFIRMED.includes(s.code)}`).toBe(`${s.code}: true`);
    });
    it('Ledger\'s six checked streams', () => {
      expect([by('CT').game, drawName(by('CT'), 'midday'), drawName(by('CT'), 'evening')]).toEqual(['Play3', 'Day', 'Night']);
      expect([by('PA').game, drawName(by('PA'), 'midday'), drawName(by('PA'), 'evening'), by('PA').naming.former]).toEqual(['PICK 3', 'Day', 'Evening', { name: 'The Daily Number', until: 2015 }]);
      expect([by('OH').game, drawName(by('OH'), 'midday'), drawName(by('OH'), 'evening')]).toEqual(['Pick 3', 'Midday', 'Evening']);
      expect([by('WI').game, by('WI').naming.former]).toEqual(['Pick 3', undefined]);          // "Daily Pick 3": no year on the lottery's site
      expect([by('MN').game, by('MN').naming.draws, by('MN').naming.former]).toEqual(['Pick 3', [], undefined]); // "Daily 3" not read on its site
      expect([by('WA').game, by('WA').naming.draws, by('WA').naming.former]).toEqual(['Pick 3', [], { name: 'Daily Game', until: 2020 }]);
    });
    it('titles are 60 characters or fewer, descriptions 155 or fewer, in the ruled forms', () => {
      for (const s of STREAMS) {
        expect(`${s.code} ${streamTitle(s).length <= 60}`).toBe(`${s.code} true`);
        expect(`${s.code} ${streamDescription(s).length <= 155}`).toBe(`${s.code} true`);
        expect(`${s.code} ${streamMonthTitle(s, '2026-09').length <= 60}`).toBe(`${s.code} true`);
        expect(streamDescription(s)).toMatch(/winning numbers, updated after every draw, with 30 days of results.*Plus today's six HitMaster numbers, free\.$/);
      }
      // SEO-1 (Ledger 12/16 11:18 PM): every title opens with the phrase people type, then "Results Today"; month pages say "Past Winning Numbers".
      expect(streamTitle(by('CT'))).toBe('Connecticut Play3 Results Today: Day & Night');
      expect(streamTitle(by('MN'))).toBe('Minnesota Pick 3 Results Today & Winning Numbers');
      expect(streamMonthTitle(by('CT'), '2026-12')).toBe('Connecticut Play3 Past Winning Numbers, December 2026');
      // Ledger 7:39 PM, B2 and B3.
      expect(streamTitle(by('GA'))).toBe('Georgia Lottery Cash 3 Results Today & Winning Numbers');   // Cash 3 first (SEO-1 ruling 4); the three draws no longer fit
      expect(streamTitle(by('DC'))).toBe('District of Columbia DC 3 Results Today & Winning Numbers');
      expect(streamTitle(by('TX'))).toBe('Texas Pick 3 Results Today: Morning, Day, Evening & Night');
      expect(streamTitle(by('NY'))).toBe('Win 3 Evening & Midday Today: NY Numbers Results');   // B3 still holds: no "winning numbers" for Numbers
      expect(streamMonthTitle(by('NY'), '2026-12')).toBe('Win 3 Past Results, December 2026');
      // SEO-1 supersedes A5: NC and SC lead with the postal form people type.
      expect(streamTitle(by('SC'))).toBe('SC Pick 3 Results Today: Midday & Evening');
      expect(streamTitle(by('NC'))).toBe('NC Pick 3 Results Today: Day & Evening');
      expect(streamTitle(by('TN'))).toBe('TN Lottery Cash 3 Results Today: Morning, Midday & Evening');
    });
    it('the page says the state\'s own draw names once, names the agency in the reference line, and gives a former name only with a year', () => {
      const pa = text(page('/pennsylvania/'));
      expect(pa.match(/Pennsylvania calls its draws Day and Evening\./g)).toHaveLength(1);
      expect(pa).toContain('PA Pick 3 results for today and the past 30 days. Also called PA Lottery Pick 3.');   // SEO-1 item 2
      expect(pa).toContain('The numbers the Pennsylvania Lottery drew, Day and Evening.');
      expect(pa).toContain('PICK 3 was called The Daily Number until 2015.');
      expect(pa).toContain('Results shown for reference. Always confirm with the Pennsylvania Lottery.');
      expect(text(page('/wisconsin/'))).not.toContain('was called');
      expect(text(page('/minnesota/'))).not.toMatch(/\bEvening,/);                                  // one unnamed daily draw
      expect(text(page('/tri-state/'))).toContain('Tri-State Pick 3 is one draw shared by Maine, New Hampshire and Vermont.');
      const az = text(page('/arizona/'));                                                           // agency not read: it is not named
      expect(az).toContain('The numbers drawn, Midday and Evening.'); expect(az).not.toContain('Arizona Lottery'); expect(az).not.toContain('calls its draws');
    });
    it('Ledger 7:06 PM: the seven streams take draw names from the supplied listing; agency and former names stay blank', () => {
      const { LISTED_DRAWS, titleDraws } = require('../site/streams'); const { streamTitle, streamDescription } = require('../site/render');
      const st = (c: string) => STREAMS.find((x: { code: string }) => x.code === c);
      expect(Object.keys(LISTED_DRAWS).filter(c => c !== 'MD').sort()).toEqual([...NAMING_NOT_CONFIRMED].sort()); // MD is page-only (MD-PAGE-01), not one of the 39
      for (const c of NAMING_NOT_CONFIRMED) expect(st(c).naming).toBeUndefined();
      expect(streamTitle(st('AZ'))).toBe('Arizona Pick 3 Results Today: Midday & Evening');
      expect(streamTitle(st('IL'))).toBe('IL Pick 3 Results Today: Midday & Evening');
      expect(streamTitle(st('KS'))).toBe('Kansas Pick 3 Results Today: Midday & Evening');
      expect(streamTitle(st('MO'))).toBe('Missouri Pick 3 Results Today: Midday & Evening');
      expect(streamTitle(st('TN'))).toBe('TN Lottery Cash 3 Results Today: Morning, Midday & Evening');
      expect(streamTitle(st('W.Canada'))).toBe('Western Canada Pick 3 Results & Winning Numbers');
      expect(streamTitle(st('NC'))).toBe('NC Pick 3 Results Today: Day & Evening');
      expect(text(page('/north-carolina/'))).toContain('North Carolina calls its draws Daytime and Evening.');
      expect(text(page('/tennessee/'))).toContain('Tennessee holds three Cash 3 draws a day: Morning, Midday and Evening.');
      expect(titleDraws(st('NC'))).toEqual(['Daytime', 'Evening']); expect(drawName(st('NC'), 'midday')).toBe('Daytime');
      expect(drawName(st('TN'), 'midday')).toBe('Midday'); expect(drawName(st('W.Canada'), 'evening')).toBe('Daily draw');
      for (const c of NAMING_NOT_CONFIRMED) { expect(streamTitle(st(c)).length).toBeLessThanOrEqual(60); expect(streamDescription(st(c)).length).toBeLessThanOrEqual(155); }
      for (const s of STREAMS) expect(`${s.code}: ${/\d\s?[ap]m|\d:\d\d/i.test(streamTitle(s) + streamDescription(s))}`).toBe(`${s.code}: false`);   // no draw time anywhere
    });
    it('"winning numbers" stands only in the title, the description, a results heading and a results caption', () => {
      const h = page('/florida/');
      const body = h.slice(h.indexOf('<body'));
      const marked = body.replace(/<(h2|h3|caption)\b[^>]*\bdata-rl\b[^>]*>[\s\S]*?<\/\1>/g, '');
      expect(body).toMatch(/winning numbers/i); expect(marked.replace(/<script[\s\S]*?<\/script>/g, '')).not.toMatch(/\bwinn/i);
      expect(lintPage('/x/', '<title>T</title><h1>a</h1><p>Today\'s winning numbers</p>').some((f: { rule: string }) => f.rule === 'no-win')).toBe(true);
      expect(lintPage('/x/', '<title>Ohio Pick 3 Winning Numbers</title><h1>a</h1><h2 data-rl>Ohio Pick 3 winning numbers</h2>').some((f: { rule: string }) => f.rule === 'no-win')).toBe(false);
      expect(lintPage('/x/', '<title>T</title><h1>a</h1><h2 data-rl>Ohio winners</h2>').some((f: { rule: string }) => f.rule === 'no-win')).toBe(true);
      expect(lintPage('/x/', '<title>Win with Ohio Winning Numbers</title><h1>a</h1>').some((f: { rule: string }) => f.rule === 'no-win')).toBe(true);
    });
    describe('rulings on the 7:30 PM report (Ledger 2026-12-15 8:06 PM, section 1)', () => {
      it('1a. New York: headings, captions and the question read "New York Numbers results", never "Numbers winning numbers"', () => {
        const ny = built.pages.filter(p => p.path.startsWith('/new-york/'));
        expect(ny.length).toBeGreaterThan(1);
        for (const p of ny) expect(p.html.replace(/<head>[\s\S]*?<\/head>/, '')).not.toMatch(/Numbers winning numbers/i);   // descriptions keep their ruled form
        expect(page('/new-york/')).toContain('>New York Numbers results</h2>');
        expect(page('/new-york/')).toContain('What are the New York Numbers results?');
        expect(page('/florida/')).toContain('>Florida Pick 3 winning numbers</h2>');
      });
      it('1c. Privacy and Terms show the Updated line, date only', () => {
        for (const path of ['/privacy/', '/terms/']) expect(page(path)).toMatch(/<p class="upd small">Updated [A-Z][a-z]{2} \d{1,2}, \d{4}<\/p>/);
      });
      it('1f. month pages follow the state-page gate: the last 7 draw days open, older rows in the HTML and soft gated, with the markup', () => {
        const months = built.pages.filter(p => /^\/florida\/\d{4}-\d\d\/$/.test(p.path)).sort((a, b) => (a.path < b.path ? 1 : -1));
        expect(months.length).toBeGreaterThan(1);
        const rowsOf = (h: string) => h.match(/<tr id="d\d\d"[^>]*>/g) ?? [];
        const all = months.flatMap(m => rowsOf(m.html));
        expect(all.filter(r => !/\bmg\b/.test(r))).toHaveLength(7);                              // open rows across the whole stream
        expect(rowsOf(months[0].html).slice(0, Math.min(7, rowsOf(months[0].html).length)).every(r => !/\bmg\b/.test(r))).toBe(true);
        const old = months[months.length - 1].html;
        expect(rowsOf(old).every(r => /class="x mg"/.test(r))).toBe(true);
        expect(old).toContain('data-gate'); expect(old).toContain('aria-controls="rs"'); expect(old).toContain('"cssSelector":".mg"');
        expect(old).toMatch(/<a class="nl" href="\/number\/\d{3}\/">/);                           // the gated rows are in the HTML
        // All-states date pages stay as they are.
        expect(built.pages.filter(p => p.type === 'date').every(p => !/\bmg\b/.test(p.html))).toBe(true);
      });
    });
    describe('SEO order (Ledger 2026-12-15 7:14 PM)', () => {
      const ldOf = (h: string) => JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]) as Record<string, any>[];
      it('1. a page with a SOFT-gated block carries the paywalled-content markup in the Rich Results format; the HARD gate has none', () => {
        const h = page('/florida/');
        const wp = ldOf(h).find(x => x['@type'] === 'WebPage')!;
        expect(wp['@context']).toBe('https://schema.org');
        expect(wp.isAccessibleForFree).toBe(false);
        expect(wp.hasPart).toEqual([{ '@type': 'WebPageElement', isAccessibleForFree: false, cssSelector: '.mg' }]);
        expect(wp.hasPart[0].cssSelector).toMatch(/^\.[a-z][a-z0-9_-]*$/);                       // a class selector, the only kind the format reads
        expect((h.match(/class="[^"]*\bmg\b/g) ?? []).length).toBeGreaterThanOrEqual(4);          // rows past 7 days, two statistics tables, the record past the open days
        // Open blocks are not marked: the first seven result rows, the latest cards, the board card.
        expect(h).not.toMatch(/<div class="rcs[^"]*\bmg\b/); expect(h).not.toMatch(/data-card[^>]*class="[^"]*\bmg\b/);
        // Pages with no soft gate have no such node; no page marks the board.
        for (const p of built.pages) {
          const has = /class="[^"]*\bmg\b/.test(p.html);
          expect(`${p.path} ${p.html.includes('isAccessibleForFree')}`).toBe(`${p.path} ${has}`);
        }
        expect(page('/today/')).not.toContain('isAccessibleForFree');
      });
      it('2. home has WebSite and Organization (name, logo, contact); other pages a breadcrumb; none of the banned types anywhere', () => {
        const home = ldOf(built.pages[0].html);
        expect(home.map(x => x['@type'])).toEqual(['WebSite', 'Organization']);
        expect(home[1].logo).toMatch(/\/anchor\.jpg$/); expect(home[1].contactPoint.email).toContain('@');
        for (const t of ['state', 'statemonth', 'game', 'record', 'results']) { const p = built.pages.find(x => x.type === t)!; expect(`${t} ${ldOf(p.html).some(x => x['@type'] === 'BreadcrumbList')}`).toBe(`${t} true`); }
        for (const p of built.pages) expect(`${p.path} ${/"@type":"(HowTo|Review|AggregateRating|Rating|Event|Offer)"/.test(p.html)}`).toBe(`${p.path} false`);
        // SEO-2 A (Ledger 12/17 9:55 PM) replaces "no questions markup" of the 12/15 order: on state pages only, and only the questions the page shows.
        for (const p of built.pages) expect(`${p.path} ${/"@type":"FAQPage"/.test(p.html)}`).toBe(`${p.path} ${p.type === 'state'}`);
      });
      it('4. plain-text questions on each state page, no markup, the time question only where a time was read, nothing about payouts or odds', () => {
        const fl = page('/florida/'); const q = text(fl.slice(fl.indexOf('<h2 id="questions">')));
        expect(q).toContain('Questions about Florida Pick 3');
        expect(q).toContain('What are the Florida Pick 3 winning numbers?');
        expect(q).toContain('How many Pick 3 drawings are there each day in Florida? Two: Midday and Evening.');
        expect(q).toContain('What does HitMaster post for Florida?'); expect(q).toContain('The six numbers are the same for every state.');
        for (const s of STREAMS) { const h = text(page(`/${s.slug}/`)); expect(`${s.code} ${/payout|odds|how to play|strategy/i.test(h)}`).toBe(`${s.code} false`); expect(`${s.code} ${/What time is the /.test(h)}`).toBe(`${s.code} ${!!DRAW_TIMES[s.code]}`); }
        expect(q).toContain('What time is the Florida Pick 3 drawing? Midday: 1:30 p.m. ET. Evening: 9:45 p.m. ET.');
        expect(text(page('/minnesota/'))).toContain('each day in Minnesota? One.');
        expect(text(page('/oklahoma/'))).not.toContain('drawings are there each day');                // not confirmed: no answer, so no question
      });
      it('5. /results/, the four game-name pages, /about/ and /how-we-grade/ exist and hold real data', () => {
        const r = page('/results/');
        // M5-R (Ledger 7:39 PM, part C): the one site line, above the table, to the web app's sign-in
        expect(r).toMatch(/<p>See every state on one screen\. <a href="[^"]+\/sign-in">Log in\.<\/a><\/p>\n<div|<p>See every state on one screen\. <a href="[^"]+\/sign-in">Log in\.<\/a><\/p>\n<table/);
        expect(text(r)).toContain('Pick 3 results today, all states');
        expect((r.match(/<tr><th scope="row"><a href="\/[a-z-]+\/">/g) ?? []).length).toBe(39);
        expect(built.pages.filter(p => p.type === 'game').map(p => p.path).sort()).toEqual(['/cash-3/', '/daily-3/', '/pick-3/', '/play-3/']);
        const cash = text(page('/cash-3/').split('<footer')[0]);
        for (const n of ['Arkansas', 'Georgia', 'Mississippi', 'Tennessee']) expect(cash).toContain(n);
        expect(cash).not.toContain('Florida');
        for (const one of ['/numbers/', '/dc-3/', '/quotidienne-3/']) expect(built.pages.some(p => p.path === one)).toBe(false);
        expect(text(page('/about/'))).toContain('Results are entered by hand each day from published results.');
        // 2026-12-16: late boards are shown since 1b, so the page may not say they are left out.
        expect(text(page('/how-we-grade/'))).not.toMatch(/only (if|when) (it|the board) was set before|not shown and not graded/);
      });
      it('SITE-FIX-1: a draw is one cell, its tiles and then its date; every row has a Midday and an Evening cell', () => {
        for (const path of ['/results/', '/pick-3/', '/cash-3/', '/daily-3/', '/play-3/']) {
          const t = /<table class="res lat">[\s\S]*?<\/table>/.exec(page(path))![0];
          expect(t).toContain('<th scope="col">State and game</th><th scope="col">Midday</th><th scope="col">Evening</th>');
          const rows = [...t.split('<tbody>')[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(m => m[1]);
          expect(rows.length).toBeGreaterThan(1);
          for (const r of rows) {
            const cells = [...r.matchAll(/<td>([\s\S]*?)<\/td>/g)].map(m => m[1]);
            expect(cells).toHaveLength(2);
            for (const c of cells) expect(c).toMatch(/^(<span class="sig"[^>]*>(<b>\d<\/b>){3}<\/span><span class="dt">[A-Z][a-z]{2} \d{1,2}(, \+\d more)?<\/span>|<span class="none" role="img" aria-label="(No draw|Not on record)">-<\/span>)$/);
          }
        }
        const la = /<a href="\/louisiana\/">[\s\S]*?<\/tr>/.exec(page('/results/'))![0];
        expect(la).toMatch(/<\/th><td><span class="none" role="img" aria-label="No draw">-<\/span><\/td><td><span class="sig"/);
        // the styles that keep a draw on its line (measured in a browser by npm run check:results-table)
        const css = page('/results/');
        for (const rule of ['.res.lat{table-layout:fixed;width:100%}', '.res.lat tbody tr{height:72px}', '.res.lat td .sig{display:flex;flex-wrap:nowrap;']) expect(css).toContain(rule);
      });
      it('SITE-FIX-1: one bottom bar, two doors, the web app first, on every page that carries it', () => {
        const bars = built.pages.map(p => /<div class="sticky[\s\S]*?<\/div>/.exec(p.html)?.[0]).filter((b): b is string => !!b);
        expect(bars.length).toBeGreaterThan(40);
        for (const b of bars) expect([...b.matchAll(/<a [^>]*>([^<]*)<\/a>/g)].map(m => m[1])).toEqual(['Log in free', 'Join the free group on Facebook']);
        expect(built.pages.map(p => p.html).join('')).not.toContain('sticky cov');
      });
      it('6. every page: self canonical, lang, an Updated line from its data, sized images; titles and descriptions unique; sitemap index with lastmod', () => {
        const titles = new Map<string, string>(); const descs = new Map<string, string>();
        for (const p of built.pages) {
          if (p.path === '/404.html') continue;
          expect(p.html).toContain(`<link rel="canonical" href="https://hitmasterzk.com${p.path}">`);
          expect(p.html).toContain('<html lang="en"');
          for (const img of p.html.match(/<img\b[^>]*>/g) ?? []) expect(`${p.path} ${/\bwidth="\d+"/.test(img) && /\bheight="\d+"/.test(img) && /\balt="/.test(img)}`).toBe(`${p.path} true`);
          if (!p.sample) { expect(`${p.path} dup-title ${titles.get(p.title) ?? ''}`).toBe(`${p.path} dup-title `); titles.set(p.title, p.path); expect(`${p.path} dup-desc ${descs.get(p.description) ?? ''}`).toBe(`${p.path} dup-desc `); descs.set(p.description, p.path); }
          if (!['legal'].includes(p.type)) expect(`${p.path} ${/class="upd[^"]*">Updated [A-Z][a-z]{2} \d{1,2}, (\d{4}|\d{1,2}:\d\d [AP]M Eastern)</.test(p.html)}`).toBe(`${p.path} true`);
        }
        const launched = buildSite({ now: at('12:00'), fixtures: withResults(), index: true });
        expect(launched.files['sitemap.xml']).toContain('<sitemapindex');
        for (const n of ['pages', 'states', 'dates', 'numbers']) expect(launched.files['sitemap.xml']).toContain(`<loc>https://hitmasterzk.com/sitemap-${n}.xml</loc>`);
        expect(launched.files['sitemap-states.xml']).toMatch(/<loc>https:\/\/hitmasterzk\.com\/florida\/<\/loc><lastmod>\d{4}-\d\d-\d\dT[\d:.]+Z<\/lastmod>/);
        expect(launched.files['sitemap-states.xml']).toMatch(/\/florida\/\d{4}-\d\d\/<\/loc>/);
        expect(launched.files['sitemap-pages.xml']).toContain('/cash-3/</loc>'); expect(launched.files['sitemap-pages.xml']).toContain('/results/</loc>');
        expect(launched.files['robots.txt']).toBe('User-agent: *\nAllow: /\nSitemap: https://hitmasterzk.com/sitemap.xml\n');
      });
      it('6. internal links: a state page links /results/, its game page, its month pages and its neighbours; home links /results/ and the game pages', () => {
        const fl = page('/florida/');
        for (const href of ['/results/', '/pick-3/']) expect(fl).toContain(`<a href="${href}">`);
        expect(fl).toMatch(/By month: <a href="\/florida\/\d{4}-\d\d\/">/); expect(fl).toMatch(/Nearby: <a href="\/georgia\/">|Next in the list:/);
        const home = built.pages[0].html;
        for (const href of ['/results/', '/pick-3/', '/cash-3/', '/daily-3/', '/play-3/']) expect(home).toContain(`<a href="${href}">`);
      });
    });
    it('one page per stream per MONTH (7:14 PM: no page per draw), every draw on it, no board card; links only go to pages that are built', () => {
      const sd = built.pages.filter(p => p.type === 'statemonth');
      expect(sd.length).toBeGreaterThanOrEqual(39);
      expect(built.pages.some(p => /^\/[a-z-]+\/\d{4}-\d\d-\d\d\/$/.test(p.path) && !p.path.startsWith('/results/'))).toBe(false);
      const one = sd.find(p => p.path.startsWith('/connecticut/'))!;
      expect(one.html).toMatch(/<th scope="col">Day<\/th><th scope="col">Night<\/th>/);
      expect(one.html.replace(/<script[\s\S]*?<\/script>/g, '')).not.toContain('data-card'); expect(one.html).toContain('"BreadcrumbList"');   // no board card element (ruling 1f brings the gate script, which names the attribute)
      expect(one.html).not.toMatch(/"@type":"(Review|AggregateRating|Offer|Event)"/);
      const paths = new Set(built.pages.map(p => p.path));
      for (const p of [page('/florida/'), one.html, built.pages[0].html]) for (const m of p.matchAll(/<a href="(\/[a-z0-9-]+\/(?:\d{4}-\d\d(?:-\d\d)?\/)?)(?:#[a-z0-9]+)?"/g)) expect(`${m[1]} ${paths.has(m[1])}`).toBe(`${m[1]} true`);
      expect(built.pages[0].html).toContain('<a href="/connecticut/">Connecticut</a>');
      expect(built.findings).toEqual([]);
    });
  });

  it('counts are right: positions, draw type, sum, odd and even, by draw', () => {
    const c = count([{ date_et: 'x', session: 'midday', result_digits: '482' }, { date_et: 'x', session: 'evening', result_digits: '117' }, { date_et: 'x', session: 'evening', result_digits: '999' }]);
    expect(c.n).toBe(3);
    expect([c.pos[0][4], c.pos[1][8], c.pos[2][2], c.pos[0][1], c.pos[1][1], c.pos[2][9]]).toEqual([1, 1, 1, 1, 1, 1]);
    expect(c.type).toEqual([1, 1, 1]);
    expect([c.sum[14], c.sum[9], c.sum[27]]).toEqual([1, 1, 1]);
    expect(c.oe).toEqual([2, 0, 0, 1]);
    expect([c.midday, c.evening]).toEqual([1, 2]);
  });
  it('all 39 stream pages are built, clean, inside 60 KB, and the home picker lists all 39', () => {
    expect(built.findings).toEqual([]);
    const states = built.pages.filter(p => p.type === 'state');
    expect(states).toHaveLength(39);
    for (const p of states) expect(Buffer.byteLength(p.html)).toBeLessThan(60 * 1024);
    const home = page('/');
    expect(home).toContain('<h2>Find your state</h2>');
    for (const st of STREAMS) expect(home).toContain(`href="/${st.slug}/"`);
    expect(text(home)).not.toMatch(/one at a time/i);
    // WELCOME-2 C: the figures are counted from the results in this build
    expect(text(home)).toMatch(/Results from 39 daily games in 42 states and provinces go in each day\. [\d,]+ draws on record since April 9, 2026\./);
    for (const [path, name] of [['/florida/', 'Florida Pick 3'], ['/pick-3/', 'Pick 3']]) {
      const h = page(path), top = h.indexOf('<section class="wtop">');
      expect(text(h)).toContain(`${name}: today's board and results.`);
      expect(top).toBeGreaterThan(h.indexOf('</h1>')); expect(top).toBeLessThan(h.indexOf('<span class="sig"'));
    }
  });
  // MKT-111 (Ledger 2026-12-15): state page v3. Soft gates: in the HTML, covered until the device is a member.
  it('v3: the two statistics tables are in the page, each inside a covered member panel, on every stream', () => {
    for (const p of built.pages.filter(x => x.type === 'state')) {
      expect((p.html.match(/<table class="st"/g) ?? []).length).toBe(2);
      expect(p.html).toMatch(/<div id="gd" class="mg" data-h hidden><div class="tw"><table class="st"><caption>Digits by position, all draws, last 30 days/);
      expect(p.html).toMatch(/<div id="gp" class="mg" data-h hidden><div class="tw"><table class="st"><caption>Pairs drawn together, all draws, last 30 days/);
      expect(p.html).not.toMatch(/Sum of the three digits|Odd and even<\/h3>|Draw type<\/h3>|Last 90 days|<summary>Since /);
    }
  });
  it('v3: all 30 days of results are in the HTML; a visitor sees the latest 7; the rest and the sort open with the member row', () => {
    for (const slug of ['florida', 'texas', 'western-canada']) {
      const h = page(`/${slug}/`);
      const sec = h.slice(h.indexOf('<h2 id="results" data-rl>'), h.indexOf('<h2 id="glance">'));
      // Ledger 12/15 5:12 PM: a results row links to that state's own page for the date.
      const rows = [...sec.matchAll(new RegExp(`<tr( class="x mg")?><th scope="row"><a href="/${slug}/(\\d{4}-\\d{2})/#d(\\d{2})"`, 'g'))];
      expect(new Set(rows.map(m => m[2] + m[3])).size).toBe(30);
      expect(new Set(rows.filter(m => !m[1]).map(m => m[2] + m[3])).size).toBe(7);
      expect(sec).toContain('<div id="rs">');
      expect(h).toContain('#rs:not(.op) .x{display:none}');
      expect(sec).toMatch(/<button class="grow" type="button" data-gate aria-expanded="false" aria-controls="rs"><span>All 30 days, sortable<\/span><span class="tag"><svg class="lk" role="img" aria-label="Locked"[^>]*><use href="#lk"\/><\/svg>Free members<\/span><\/button>/);
      expect(sec).toContain('<p class="x"><button class="sbtn" type="button" data-sort="rs" data-alt="Newest first">Oldest first</button></p>');
    }
  });
  it('v3 order and copy: eyebrow, h1, two result cards, board card, results, at a glance, record, closing card, how to read', () => {
    const h = page('/florida/');
    expect(h).toContain('<title>Florida Lottery Pick 3 Results Today: Midday &amp; Evening</title>');
    expect(h).toContain('<p class="eyebrow mono">FL Pick 3</p>');
    expect(h).toContain("<h1>Florida Lottery Pick 3 results today, and today's 6 numbers</h1>");
    expect(text(h)).toContain('Updated Dec 13, 4:18 PM Eastern');
    const order = ['<div class="rcs"><div class="rc"><h3>Florida Pick 3 Midday, ', '<div class="rc"><h3>Florida Pick 3 Evening, ', '<section class="bc" data-card', '<nav class="jump"', '<h2 id="results" data-rl>Florida Pick 3 winning numbers</h2>', '<h2 id="glance">Florida at a glance</h2>', '<h2 id="record">HitMaster on the record in Florida</h2>', '<h2>One email opens all of it</h2>', '<h2 id="how">How to read this page</h2>'].map(x => h.indexOf(x));
    expect(order.every(i => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text(h)).toContain('Results At a glance Our record How to read this page');
    // at a glance: the note, then the two open lines, then the member rows and the Pro row
    const g = text(h.slice(h.indexOf('<h2 id="glance">'), h.indexOf('<h2 id="record">')));
    expect(g).toContain('Last 30 days, through Dec 13, 2026.');
    expect(g).toMatch(/These are counts of past draws\. Past draws do not change future draws\. Every combination is equally likely on every draw\. 60 draws on record in the last 30 days: 30 at midday and 30 in the evening\. \d+ of them had a repeated digit\. Digit counts by position/);
    expect(g).toContain('Across 60 draws, an even spread would be 6 per digit in each position.');
    for (const row of ['Digit counts by position', 'Pairs drawn together']) expect(h).toMatch(new RegExp(`<button class="grow" type="button" data-gate aria-expanded="false" aria-controls="g[dp]"><span>${row}</span>`));
    expect(h).toMatch(/<a class="grow" href="\/pro\/"><span>All 220 sets, with counts<\/span><span class="tag p"><svg[^>]*><use href="#lk"\/><\/svg>Pro<\/span><\/a>/);
    // the record: the last 3 graded days open, one line each; the rest of the 45 behind the member row; the full record behind Pro
    const rec = h.slice(h.indexOf('<h2 id="record">'), h.indexOf('<h2>One email opens all of it</h2>'));
    const open = rec.slice(0, rec.indexOf('data-gate'));
    expect((open.match(/<li><b>/g) ?? []).length).toBe(3);
    for (const li of rec.matchAll(/<li><b>[^<]*<\/b> ([^<]*)<\/li>/g)) expect(li[1]).toMatch(/^(No match|\d{3} in (any|exact) order, (Midday|Evening)( \(Board set [^()]+\))?(; \d{3} in (any|exact) order, (Midday|Evening)( \(Board set [^()]+\))?)*)$/);
    expect(rec).toMatch(/aria-controls="r45"><span>All 45 days, matches and misses<\/span>/);
    expect(rec).toContain('<ul class="recl mg" id="r45" data-h hidden>');
    expect(rec).toMatch(/<a class="grow" href="\/pro\/"><span>The full record since April 9, 2026<\/span>/);
    expect(h).toContain('<div class="card close"><h2>One email opens all of it</h2><a class="tb" href="#email" data-open>Open all six, free</a></div>');
    // how to read, verbatim
    for (const l of ['Straight match: our number came up in the exact order drawn.', 'Box match: the same three digits came up in any order.', 'Midday and evening are the two parts of the day a state draws in. Some states draw more than once in each.', 'Counts show what was drawn. They do not show what will be drawn.']) expect(text(h)).toContain(l);
    expect(text(h)).not.toMatch(/Draw times|Checked against|unchecked/i);
    expect(text(page('/new-york/'))).toContain('Checked against the state source through December 1, 2026.');
    expect(page('/tri-state/')).toContain("<h1>Maine, New Hampshire and Vermont Pick 3 results, and today's 6 numbers (Tri-State)</h1>");
  });
  it('v3 board card on a state page: one open, five covered, the state line, the field; before release the one line and yesterday\'s graded board', () => {
    const h = page('/florida/'); // built at noon
    const card = h.slice(h.indexOf('<section class="bc" data-card'), h.indexOf('<nav class="jump"'));
    expect(card).toMatch(/data-board="allday:2026-12-14"/);
    expect((card.match(/class="tl" role="img"/g) ?? []).length).toBe(1);
    expect(card).toMatch(/class="tl" role="img" aria-label="Number posted 1st: \d \d \d"><i>#1<\/i>/);
    expect((card.match(/<div class="tl cv">/g) ?? []).length).toBe(5);
    expect((card.match(/<b>\d{3}<\/b>/g) ?? []).length).toBe(1);                      // one number, and no other digits in the card's tiles
    expect(text(card)).toContain("Set before today's Florida draws. One is open; your email opens the other five.");
    expect(card).toContain('data-lead="site_stream" data-stream="florida"');
    expect(h).toMatch(/<div class="sticky" hidden><a class="btn app" href="https:\/\/app\.hitmasterzk\.com\/sign-in">Log in free<\/a><a class="tb" href="https:\/\/www\.facebook\.com\/groups\/[^"]*" rel="noopener">Join the free group on Facebook<\/a><\/div>/);
    const early = buildSite({ now: at('08:00'), fixtures: withResults(40, ['FL']) }).pages.find(x => x.path === '/florida/')!.html;
    const c2 = early.slice(early.indexOf('<section class="bc" data-card'), early.indexOf('<nav class="jump"'));
    expect(text(c2)).toContain("Today's board posts at 8:45 AM Eastern.");
    expect(c2).toContain('data-board="allday:2026-12-13"');
    expect(c2).not.toContain('data-board="allday:2026-12-14"');
  });
  it('v3 rows: nothing on a covered row or in a member panel names a likelihood or a ranking', () => {
    for (const p of built.pages.filter(x => x.type === 'state')) {
      const body = text(p.html.slice(p.html.indexOf('<h2 id="glance">'), p.html.indexOf('<h2 id="how">')));
      expect(body).not.toMatch(/chance|likelier|odds|improve|better|win|predict|guarantee|due\b|hot|cold|\bmost\b|\bleast\b|\btop\b|rank/i);
    }
    const pairs = /<caption>Pairs drawn together, all draws, last 30 days<\/caption>[\s\S]*?<\/table>/.exec(page('/florida/'))![0];
    expect([...pairs.matchAll(/<th scope="row">(\d+)<\/th>/g)].map(m => +m[1])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect([...pairs.matchAll(/<th scope="col">(\d+)<\/th>/g)].map(m => +m[1])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it('pairs drawn together: counts draws that held both digits; a digit with itself needs it twice', () => {
    const { pairCounts } = require('../site/stats');
    const c = pairCounts([{ date_et: 'x', session: 'midday', result_digits: '482' }, { date_et: 'x', session: 'evening', result_digits: '117' }, { date_et: 'x', session: 'evening', result_digits: '999' }, { date_et: 'x', session: 'evening', result_digits: '284' }]);
    expect([c[2][4], c[2][8], c[4][8], c[1][1], c[1][7], c[9][9], c[7][7], c[4][2]]).toEqual([2, 2, 2, 1, 1, 1, 0, 0]);
    expect(c.flat().reduce((a: number, b: number) => a + b, 0)).toBe(3 + 2 + 1 + 3);
  });
  it('natural order only: digits 0 to 9 in order, nothing sorted by count', () => {
    const h = page('/florida/');
    const digits = /<caption>Digits by position, all draws, last 30 days<\/caption>[\s\S]*?<\/table>/.exec(h)![0];
    expect([...digits.matchAll(/<th scope="row">(\d+)<\/th>/g)].map(m => +m[1])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(text(h)).not.toMatch(/most drawn|least drawn|overdue|top numbers|best numbers|streak|since last|rank/i);
  });
  it('an evening-only stream: one sentence with no split; Canadian streams name the provincial lottery in the page body', () => {
    const h = page('/western-canada/');
    expect(text(h)).toContain('30 draws on record in the last 30 days. ');
    expect(text(h)).not.toMatch(/at midday and/);
    expect(text(h)).toContain('Across 30 draws, an even spread would be 3 per digit in each position.');
    expect(text(h)).toContain('Results shown for reference. Always confirm with your provincial lottery.');
    expect(text(page('/ontario/'))).toContain('Results shown for reference. Always confirm with OLG.');
    expect(text(page('/florida/'))).not.toContain('provincial lottery.  ');
    expect(text(page('/oklahoma/'))).toContain('Evening draw on record. Midday draw not on record here.');
  });
  it('a multi-draw stream lists every result, counts draws not days, and names no draw', () => {
    const h = page('/texas/');
    expect(text(h)).toContain('Texas holds more than one draw in this part of the day. Each result is shown.');
    expect(text(h)).toContain('120 draws on record in the last 30 days: 60 at midday and 60 in the evening.');
    expect(text(h)).toContain('Across 120 draws, an even spread would be 12 per digit in each position.');
    const latest = /<h3>Texas Pick 3 Midday, [^<]*<\/h3>[\s\S]*?<p class="res">([\s\S]*?)<\/p>/.exec(h)![1];
    expect((latest.match(/class="sig"/g) ?? []).length).toBe(2);
    // Ledger 12/15 5:12 PM: the lottery's own draw names are said once, in one sentence; no result is labelled with one.
    expect(text(h)).toContain('The Texas Lottery holds four Pick 3 draws a day: Morning, Day, Evening and Night. This page groups them into midday and evening.');
    // SEO-2 A: and its row in the draw schedule, which is taken out here before counting.
    expect(text('<body' + h.split('<body')[1].replace(/<h2 id="schedule">[\s\S]*?<nav class="jump"/, '<nav class="jump"')).replace(/Morning: 10:00 a\.m\. CT/, '').match(/\bMorning\b/g)).toHaveLength(1);   // once in the page, plus the time answer (SEO part 3); the title also lists the draws (Ledger 7:39 PM, B2)
    expect(text(h)).not.toMatch(/\b(Day draw|first draw|second draw)\b/);
    expect(text(page('/florida/'))).not.toContain('holds more than one draw');
  });
  it('a window with fewer than 20 draws says so; 20 is enough', () => {
    const ok = buildSite({ now: at('12:00'), fixtures: withResults(20, ['WA']) }).pages.find(x => x.path === '/washington/')!.html;
    expect(ok).not.toContain(NOT_ENOUGH);
    const b = buildSite({ now: at('12:00'), fixtures: withResults(19, ['WA']) });
    const h = b.pages.find(x => x.path === '/washington/')!.html;
    expect((h.match(new RegExp(NOT_ENOUGH, 'g')) ?? []).length).toBe(2); // one in each covered member panel
    expect(h).not.toContain('<table class="st"');
    expect(b.pages.filter(p => p.type === 'state')).toHaveLength(1);
    expect(b.pages[0].html).not.toContain('Find your state'); // picker waits for all 39
  });
  it('date pages: one per day on record, every stream on one line, multi-draw results all shown, coverage line true', () => {
    const dates = built.pages.filter(p => p.type === 'date');
    expect(dates).toHaveLength(120);
    const h = page('/results/2026-12-12/');
    expect(h).toContain('<h1>Three-digit draws for December 12, 2026</h1>');
    expect(text(h)).toContain('Covers all 39 games.');
    expect(text(h)).not.toMatch(/Verified results only|of 39 games/);
    const mid = /<h2>Midday draws<\/h2>([\s\S]*?)<h2>Evening draws<\/h2>/.exec(h)![1];
    expect(text(mid)).toContain('Tennessee and Texas hold more than one draw in this part of the day. Each result is shown.');
    const tx = /<th scope="row">Texas<\/th><td>([\s\S]*?)<\/td>/.exec(mid)![1];
    expect((tx.match(/class="sig"/g) ?? []).length).toBe(2);
    expect((mid.match(/<th scope="row">/g) ?? []).length).toBe(31); // the 31 streams with a midday draw
    expect(mid).toMatch(/<a class="nl" href="\/number\/\d{3}\/">/);
    expect(h).toContain('href="/results/2026-12-11/"');
    expect(h).toContain('href="/results/2026-12-13/"');
    expect(h.split('Results shown for reference. Always confirm with your state lottery.').length - 1).toBeGreaterThanOrEqual(3);
    expect(text(h)).not.toMatch(/\b(Morning|Night)\b/);
    for (const p of dates) expect(Buffer.byteLength(p.html)).toBeLessThan(60 * 1024);
  });
  it('number pages: all 1,000, two lists with plain counts, newest first, nothing else counted', () => {
    const nums = built.pages.filter(p => p.type === 'number');
    expect(nums).toHaveLength(1000);
    for (const p of nums) expect(Buffer.byteLength(p.html)).toBeLessThan(60 * 1024);
    const raw = JSON.parse(fs.readFileSync(withResults(), 'utf8')).results as any[];
    const exact = raw.filter(r => r.result_digits === '482').length;
    const any = raw.filter(r => r.result_digits.split('').sort().join('') === '248').length;
    const h = page('/number/482/');
    expect(h).toContain('<h1>4-8-2: where and when it drew</h1>');
    expect(text(h)).toContain('On record since April 9, 2026. Covers all 39 games.');
    expect(text(h)).toContain('Past draws do not change future draws. Every combination is equally likely on every draw.');
    expect(text(h)).toContain(`${exact === 1 ? '1 draw' : `${exact} draws`} on record in the order 4-8-2.`);
    expect(text(h)).toContain(`${any} draws on record with the digits 4-8-2 in any order.`);
    const anyTable = h.slice(h.indexOf('<h2>Drawn in any order</h2>'));
    expect((anyTable.match(/<tr><td>/g) ?? []).length).toBe(any);
    const ds = [...anyTable.matchAll(/href="\/results\/(\d{4}-\d{2}-\d{2})\/"/g)].map(m => m[1]);
    expect(ds).toEqual([...ds].sort().reverse());
    expect(text(h)).not.toMatch(/%|most|least|overdue|since last|days since|average|expected/i);
    // a triple has one arrangement: both lists are the same draws
    const t = page('/number/777/');
    const n777 = raw.filter(r => r.result_digits === '777').length;
    expect((t.match(/<tr><td>/g) ?? []).length).toBe(n777 * 2);
  });
  it('rows before April 9, 2026 never reach a date or number page', () => {
    const f = withResults(3, ['TX']);
    const raw = JSON.parse(fs.readFileSync(f, 'utf8'));
    raw.results.push({ jurisdiction: 'TX', game: 'Pick 3', date_et: '2026-02-03', session: 'midday', result_digits: '555', comboset_sorted: '', checked: false, draw_no: 1 });
    fs.writeFileSync(f, JSON.stringify(raw));
    const b = buildSite({ now: at('12:00'), fixtures: f });
    expect(b.pages.find(p => p.path === '/results/2026-02-03/')).toBeUndefined();
    const five = b.pages.find(p => p.path === '/number/555/')!.html;
    expect(five).not.toContain('Feb 3');
    expect(text(b.pages.find(p => p.path === '/results/2026-12-12/')!.html)).toContain('Covers 1 of 39 games.');
    expect(b.findings).toEqual([]);
  });
  it('every results block carries the reference line; the word "official" never appears', () => {
    const h = page('/texas/');
    expect(h.split('Results shown for reference. Always confirm with the Texas Lottery.').length - 1).toBeGreaterThanOrEqual(2);
    expect(h).toContain('Results shown for reference. Always confirm with your state lottery.');
    expect(text(h)).not.toMatch(/\bofficial/i);
  });
  // MKT-109 (Ledger order 2026-12-15) — the email box on the public site.
  describe('the email box (MKT-109)', () => {
    const rr = buildSite({ now: at('09:00'), fixtures: withResults(40, ['FL']) });
    const pg = (path: string) => rr.pages.find(x => x.path === path)!.html;
    it("is on home, /today/, /free/ and a state page, once each, with Ledger's words", () => {
      for (const [path, id] of [['/', 'site_home'], ['/today/', 'site_today'], ['/free/', 'site_free'], ['/florida/', 'site_stream']] as const) {
        const h = pg(path);
        expect([path, (h.match(/<form/g) ?? []).length, (h.match(/data-lead="/g) ?? []).length]).toEqual([path, 1, 1]);
        expect(h).toContain(`data-lead="${id}"`);
        const t = text(h);
        for (const line of ['Email address', 'Open all six, free', "We'll send you one scored board, then write when the daily email starts. Free. Unsubscribe any time. 18 and over. No password. No card.", 'or join the free group on Facebook',

          "You're on the list. Today's numbers are on this page every morning."]) expect(t).toContain(line);
        expect(h).toContain("That doesn't look like an email address. Check it and try again.".replace("'", '&#39;').replace('&#39;', "'"));
        expect(h).toContain('Something went wrong. Try again in a minute.');
        expect(h).toMatch(/<noscript><p class="ns">Turn on JavaScript to open all six, or <a href="[^"]*" rel="noopener">join the free group on Facebook<\/a>\.<\/p><\/noscript>/); // ruling Q1: the one line, no second path
        expect(h).not.toContain('Opening soon</small>');
      }
    });
    it('is on no other page, and those pages carry no form script', () => {
      // SEO-1: the search pages show our board, and the board card carries the box (LEDGER CHECK).
      for (const p of rr.pages.filter(x => !['/', '/today/', '/free/'].includes(x.path) && x.type !== 'state' && x.type !== 'statepart' && x.type !== 'guide')) {
        expect([p.path, /<form|data-lead=/.test(p.html)]).toEqual([p.path, false]);
        expect([p.path, p.html.includes('challenges.cloudflare.com')]).toEqual([p.path, false]);
      }
    });
    it('loads nothing from outside with the page: the bot check is fetched only when the field is touched', () => {
      const h = pg('/');
      expect(h).not.toMatch(/<script[^>]+src="https:\/\/challenges\.cloudflare\.com/);
      expect(rr.files['hm.js']).toMatch(/inp\.addEventListener\('focus',load\)/);
      expect((h.match(/<script data-hm>/g) ?? []).length).toBe(1);
    });
    it('a bot-check key of the wrong length stops the build, and the message does not repeat it (C4)', () => {
      const keep = process.env.SITE_TURNSTILE_SITE_KEY;
      try {
        process.env.SITE_TURNSTILE_SITE_KEY = 'x'.repeat(35);
        expect(() => buildSite({ empty: true })).toThrow(/SITE_TURNSTILE_SITE_KEY is 35 characters; a bot-check site key is exactly 24/);
        try { buildSite({ empty: true }); } catch (e) { expect(String(e)).not.toContain('x'.repeat(35)); }
      } finally { process.env.SITE_TURNSTILE_SITE_KEY = keep; }
    });
    it('with no bot-check key there is no field: the card keeps its one open number and the Facebook door', () => {
      const keep = process.env.SITE_TURNSTILE_SITE_KEY; delete process.env.SITE_TURNSTILE_SITE_KEY;
      try {
        const off = buildSite({ now: at('09:00'), fixtures: withResults(40, ['FL']) });
        expect(off.findings).toEqual([]);
        for (const p of off.pages) expect([p.path, /<form|data-lead=|challenges\.cloudflare|functions\/v1\/web-lead/.test(p.html)]).toEqual([p.path, false]);
        const fl = off.pages.find(x => x.path === '/florida/')!.html;
        expect((fl.match(/<div class="tl cv">/g) ?? []).length).toBe(5);
        expect(fl).toMatch(/<a class="(?:btn|tb)" data-hero-btn href="https:\/\/www\.facebook\.com\/groups\/[^"]*" rel="noopener">Join the free group on Facebook<\/a>/);
        expect(fl).not.toContain('<section class="after"');
        expect(text(off.pages.find(x => x.path === '/privacy/')!.html)).not.toContain('daily email list');
      } finally { process.env.SITE_TURNSTILE_SITE_KEY = keep; }
    });
    it('the ?src= tag is letters, digits and underscore, 24 at most, or it is dropped', () => {
      expect(rr.files['hm.js']).toContain("/^[A-Za-z0-9_]{1,24}$/.test(q)?q:''");
    });
  });
});

describe('late boards: counted, never timed (Ledger 2026-12-16, 10:35 AM)', () => {
  const fs = require('fs'); const os = require('os'); const path = require('path');
  const { applyLateRule, cutoffFor } = require('../site/data');
  const raw = JSON.parse(fs.readFileSync(fixtures, 'utf8'));
  const allday = (d: string) => raw.matches.filter((m: any) => m.scope === 'allday' && m.slate_date === d);
  const dates: string[] = [...new Set<string>(raw.boards.filter((b: any) => b.scope === 'allday').map((b: any) => b.slate_date))].sort();
  const usable = dates.filter(d => d >= '2026-12-07' && d <= '2026-12-13' && allday(d).some((m: any) => m.session === 'midday') && allday(d).some((m: any) => m.session === 'evening'));
  const LATE = usable[0], BACK = usable[1];
  const streams: string[] = [...new Set<string>(raw.matches.map((m: any) => m.jurisdiction))];
  raw.cutoffs = streams.flatMap(s => [{ stream: s, name: 'Midday', cutoff_et: '13:00:00', no_sunday: false }, { stream: s, name: 'Night', cutoff_et: '21:00:00', no_sunday: false }]);
  const next = (d: string) => new Date(Date.parse(d + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
  for (const b of raw.boards) {
    if (b.scope === 'allday' && b.slate_date === LATE) b.board_set_at = `${LATE}T19:00:00+00:00`;       // 2:00 PM Eastern, after every midday cutoff
    else if (b.scope === 'allday' && b.slate_date === BACK) b.board_set_at = `${next(BACK)}T18:00:00+00:00`; // written the next day
    else b.board_set_at = `${b.slate_date}T11:00:00+00:00`;                                               // 6:00 AM Eastern
  }
  // A state page is built only for a stream with results on record.
  raw.results = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 11, 13) - i * 86400000).toISOString().slice(0, 10)).flatMap(d => ['midday', 'evening'].map(session => ({ jurisdiction: 'FL', game: 'Pick 3', date_et: d, session, result_digits: '482', comboset_sorted: '{2,4,8}', checked: false, draw_no: 1 })));
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'late-')), 'f.json');
  fs.writeFileSync(f, JSON.stringify(raw));
  const built = buildSite({ now: at('12:00'), fixtures: f });
  const all = built.pages.map(p => p.html).join('\n');
  const record = built.pages.find(p => p.path === '/record/')!.html;
  const rowOf = (d: string) => new RegExp(`<tr><th scope="row">(?:(?!</tr>).)*${d}(?:(?!</tr>).)*</tr>`, 's').exec(record)?.[0] ?? '';

  it('the fixture has what the test needs', () => { expect(LATE).toBeTruthy(); expect(BACK).toBeTruthy(); expect(built.findings).toEqual([]); });
  const run = () => applyLateRule({ boards: raw.boards, matches: raw.matches, days: raw.days, cutoffs: raw.cutoffs });
  const { onTime, proofLine, cardState } = require('../site/render');
  it('a late board keeps every mark, and no page says when it was set', () => {
    expect(rowOf(LATE)).toMatch(/match in [^"]* midday"/); expect(rowOf(BACK)).toContain(`data-board="allday:${BACK}"`);
    expect(all).not.toMatch(/Board set |set after the draw|class="small late"/i); expect(rowOf(LATE)).not.toContain('2:00 PM');
    expect(run().matches.filter((m: any) => m.scope === 'allday' && m.slate_date === LATE).length).toBe(allday(LATE).length);
    for (const m of run().matches.filter((x: any) => x.scope === 'allday' && x.slate_date === LATE)) expect(m.after_draw).toBe(m.session === 'midday');
    expect([...new Set(run().boards.filter((b: any) => b.after_draw).map((b: any) => `${b.slate_date}|${b.scope}`))]).toEqual([`${BACK}|allday`]);
  });
  it('the graded board on the welcome is the nearest on-time day, and the proof line never features a late match', () => {
    const rows = (d: string) => built.data.boards.filter((b: any) => b.scope === 'allday' && b.slate_date === d);
    expect([onTime(rows(LATE), raw.cutoffs), onTime(rows(BACK), raw.cutoffs)]).toEqual([false, false]);
    for (const d of [LATE, BACK]) { const last = cardState({ data: built.data, today: next(d) }).last; if (last) expect(last.date < LATE).toBe(true); }
    expect(proofLine({ data: built.data, today: '2026-12-14' }, BACK)).not.toMatch(/ drew /);
    expect(proofLine({ data: built.data, today: '2026-12-14' }, LATE)).not.toMatch(/ Midday\./);
  });
  it('a late board of today shows no time on its card, and the page script prints none either', () => {
    const boards = raw.boards.filter((b: any) => b.scope === 'allday' && b.slate_date === LATE);
    const card = require('../site/render').boardCard({ data: { ...built.data, boards, days: [] }, today: LATE, alldayDue: true }, 'site_home', 'home');
    expect(card).toContain('data-st="b"'); expect(card).toContain('data-m0=""'); expect(card).not.toMatch(/2:00 PM|data-l0="[^"]*\{t\}/);
    const { V3_JS } = require('../site/v3'); expect(V3_JS).toContain("(j.before?tm+' · ':'')+dy"); expect(V3_JS).toContain('s.hidden=!s.textContent');
  });
  it('How we grade says it once, in plain words', () => {
    expect(built.pages.find(p => p.path === '/how-we-grade/')!.html).toContain('Some past boards were completed after their draws. They are graded the same way and count in the totals.');
  });
  it('the database\'s answer wins over the one worked out here', () => {
    const said = applyLateRule({ boards: raw.boards.map((b: any) => ({ ...b, after_draw: false })), matches: raw.matches.map((m: any) => ({ ...m, after_draw: false })), days: [], cutoffs: raw.cutoffs });
    expect([...said.boards, ...said.matches].some((x: any) => x.after_draw)).toBe(false);
  });
  it('only /record/ says a day had no board; a stream with no cutoff on file shows no match; multi-draw uses the latest cutoff', () => {
    for (const p of built.pages.filter(x => x.path !== '/record/')) expect(p.html).not.toMatch(/No board was posted this day/);
    const one = { slate_date: LATE, scope: 'allday', rank: 1, posted_order: '123', board_set_at: `${LATE}T16:00:00+00:00` }; // 11:00 AM Eastern
    const m = (j: string, s: string) => ({ slate_date: LATE, scope: 'allday', rank: 1, posted_order: '123', jurisdiction: j, session: s, match_type: 'box' });
    const cut = [{ stream: 'TX', name: 'Morning', cutoff_et: '10:30:00', no_sunday: false }, { stream: 'TX', name: 'Day', cutoff_et: '12:57:00', no_sunday: false }];
    expect(cutoffFor(cut, 'TX', 'midday')).toBe('12:57');
    const out = applyLateRule({ boards: [one], matches: [m('TX', 'midday'), m('ZZ', 'midday')], days: [], cutoffs: cut } as any);
    expect(out.matches.map((x: any) => x.jurisdiction)).toEqual(['TX']);
  });
});

it('the /pro/ brief is not read from the public bucket (wrong variant; Ledger 2026-12-14)', async () => {
  const { fetchProBrief, PRO_BRIEF_FROM_PUBLIC_BUCKET } = require('../site/build');
  expect(PRO_BRIEF_FROM_PUBLIC_BUCKET).toBe(false);
  const real = global.fetch; let called = false;
  (global as any).fetch = async () => { called = true; throw new Error('must not fetch'); };
  try { expect(await fetchProBrief(new Date('2026-12-14T12:00:00-05:00'), '/tmp/x')).toBeUndefined(); } finally { (global as any).fetch = real; }
  expect(called).toBe(false);
});

// MKT-110 C3 (Ledger 2026-12-15): the email's board picture is hosted by the site publish, and no page changes.
describe('picture hosting for the welcome email', () => {
  const { boardStills, BOARD_STILL_DAYS } = require('../site/build');
  const { boardStillPath } = require('../site/config');
  const fs = require('fs'); const os = require('os'); const path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stills-'));
  const base = buildSite({ now: at('09:00'), fixtures });
  const released: string[] = [...new Set(base.data.boards.filter(b => b.scope === 'allday').map(b => b.slate_date))].sort();
  const next = new Date(Date.parse(released[released.length - 1] + 'T12:00:00Z') + 86_400_000).toISOString().slice(0, 10);
  for (const d of [...released, next]) fs.writeFileSync(path.join(dir, `board_allday_${d}.jpg`), 'x');
  const r = buildSite({ now: at('09:00'), fixtures, boardStillDir: dir });
  const stills = Object.keys(r.assets).filter(k => k.startsWith('img/board/'));
  it('copies the newest released boards to a stable address, and never a board that is not released', () => {
    expect(boardStillPath('2026-12-15')).toBe('/img/board/allday-2026-12-15.jpg');
    // MKT-111: only a fully graded day's picture is hosted. Today's board (released, not graded) is never among them.
    const graded = released.filter(d => base.data.days.some(x => x.slate_date === d && x.scope === 'allday' && x.graded_final));
    expect(graded).not.toContain('2026-12-14');
    expect(released).toContain('2026-12-14');
    expect(stills).toEqual(graded.slice(-BOARD_STILL_DAYS).map(d => `img/board/allday-${d}.jpg`));
    expect(stills.length).toBeGreaterThan(0);
    expect(stills).not.toContain(`img/board/allday-${next}.jpg`);
    expect(r.assets[stills[0]]).toBe(path.join(dir, `board_allday_${graded.slice(-BOARD_STILL_DAYS)[0]}.jpg`));
  });
  it('a date with no still on disk is skipped, not an error', () => {
    expect(boardStills(['2026-01-01', 'not-a-date'], dir)).toEqual({});
  });
  it('changes no page: the HTML is the same with and without the pictures, and nothing links them', () => {
    expect(r.pages.map(p => p.html)).toEqual(base.pages.map(p => p.html));
    for (const p of r.pages) expect(p.html).not.toContain('/img/board/');
    expect(Object.keys(base.assets).filter(k => k.startsWith('img/board/'))).toEqual([]); // a sample build takes none from the repo
    expect(r.files['_headers']).toContain('/img/board/*\n  X-Robots-Tag: noindex');
  });
});
