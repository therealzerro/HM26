/**
 * ORDER SEO-1 (Ledger 12/16 11:18 PM): state pages from the keyword data, four search pages, Cash 3 first, never the
 * results site's name. Built from the sample fixtures.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { maxFor } from '@/lib/resultGuard';
import { buildSite } from '@/site/build';
import { VERBATIM, lintPage, lintText, visibleText } from '@/site/lint';
import { SEARCH, SEARCH_QUESTIONS, leadOf, predictionQuestion } from '@/site/keywords';
import { PAGE_ONLY, STREAMS } from '@/site/streams';
import { streamTitle } from '@/site/render';

const fixtures = path.join(__dirname, '..', 'site', 'fixtures', 'sample.json');
/** The sample fixtures plus 40 days of made-up results for every state (as __tests__/siteBuild.test.ts does). */
function withResults(days = 40): string {
  const raw = JSON.parse(fs.readFileSync(fixtures, 'utf8'));
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const results: any[] = [];
  for (const st of STREAMS) for (let i = 0; i < days; i++) {
    const date = new Date(Date.UTC(2026, 11, 13) - i * 86400000).toISOString().slice(0, 10);
    for (const session of st.sessions) for (let n = 1; n <= maxFor(st.code, session); n++)
      results.push({ jurisdiction: st.code, game: st.game, date_et: date, session, result_digits: String(Math.floor(rnd() * 1000)).padStart(3, '0'), comboset_sorted: '', checked: false, draw_no: n });
  }
  raw.results = results;
  raw.streams = STREAMS.map(st => ({ jurisdiction: st.code, checked_through: null, last_import_at: '2026-12-13T21:18:00Z' }));
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'seo1-')), 'f.json');
  fs.writeFileSync(f, JSON.stringify(raw));
  return f;
}
const out = buildSite({ now: new Date('2026-12-13T17:00:00Z'), fixtures: withResults() });
const html = (p: string) => out.pages.find(x => x.path === p)?.html as string;
const by = (c: string) => STREAMS.find(s => s.code === c)!;
const h1 = (h: string) => visibleText(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(h)![1]);
const firstP = (h: string) => visibleText(/<\/section>\s*<p>([\s\S]*?)<\/p>/.exec(h.slice(h.indexOf('<h1')))![1]);

describe('SEO-1 item 1: title and first line lead with the phrase people type', () => {
  it('every listed state that has a page here', () => {
    for (const code of Object.keys(SEARCH).filter(c => c !== 'MD')) {
      const s = by(code);
      expect([code, streamTitle(s).startsWith(code === 'NY' ? 'Win 3 Evening' : SEARCH[code].lead)]).toEqual([code, true]);
      const h = html(`/${s.slug}/`);
      if (!h) continue;   // no sample rows for this state
      expect([code, h1(h).startsWith(code === 'NY' ? 'Win 3 Evening' : SEARCH[code].lead)]).toEqual([code, true]);
    }
  });
  it('the exact phrases from the order', () => {
    expect(['NC', 'SC', 'NJ', 'KY', 'GA', 'FL', 'VA', 'TX', 'PA', 'IL', 'OH', 'MI', 'TN', 'MD'].map(c => SEARCH[c].lead)).toEqual([
      'NC Pick 3', 'SC Pick 3', 'NJ Pick 3', 'KY Pick 3', 'Georgia Lottery Cash 3', 'Florida Lottery Pick 3', 'VA Lottery Pick 3', 'Texas Pick 3',
      'PA Pick 3', 'IL Pick 3', 'Ohio Lottery Pick 3', 'Michigan Lottery Daily 3', 'TN Lottery Cash 3', 'MD Pick 3']);
    expect(SEARCH.NY.aka).toEqual(['Pick 3 NY', 'NY Numbers']);
    expect(SEARCH.VA.aka).toEqual(['Virginia Lottery Pick Three']);
  });
});

describe('SEO-1 item 2: "results today", midday and evening lines, "past winning numbers" on the archive', () => {
  const pages = STREAMS.filter(s => !s.covers && html(`/${s.slug}/`));
  it('is checked on several state pages', () => expect(pages.length).toBeGreaterThan(3));
  it('every state page: "results today" in the first line, "results for today" in the first paragraph, both part-of-day headings', () => {
    for (const s of pages) {
      const h = html(`/${s.slug}/`);
      expect([s.code, /results today/.test(h1(h))]).toEqual([s.code, true]);
      expect([s.code, firstP(h).includes('results for today and the past 30 days')]).toEqual([s.code, true]);
      for (const z of s.sessions) expect([s.code, z, /<div class="rc"><h3>[^<]+, /.test(h)]).toEqual([s.code, z, true]);
    }
    expect(html('/florida/')).toMatch(/<h3>Florida Pick 3 Midday, [^<]*<\/h3>[\s\S]*<h3>Florida Pick 3 Evening, /);
  });
  it('the archive: "Past … winning numbers" heading (results for Numbers), month titles say it too', () => {
    expect(html('/florida/')).toContain('<h2 id="past" data-rl>Past Florida Lottery Pick 3 winning numbers</h2>');
    const months = out.pages.filter(p => p.type === 'statemonth' && p.path.startsWith('/florida/'));
    for (const m of months) expect(m.title).toMatch(/^Florida Lottery Pick 3 Past Winning Numbers, /);
  });
});

describe('SEO-1 item 3: the four search pages', () => {
  const paths = ['/pick-3-numbers-today/', '/all-states-lottery-results/', '/3-digit-lottery/', '/win-3-today/'];
  it('exist, pass the site lint, and run: first line, then the board, then results', () => {
    for (const p of paths) {
      const h = html(p);
      expect([p, !!h]).toEqual([p, true]);
      expect([p, lintPage(p, h)]).toEqual([p, []]);
      const body = h.slice(h.indexOf('<h1'));
      const first = body.indexOf('</h1>\n<p>'), board = body.indexOf('<section class="bc" data-card'), table = body.indexOf('<table class="res lat">');
      expect([p, first > 0 && first < board && board < table]).toEqual([p, true]);
    }
    expect(h1(html('/pick-3-numbers-today/'))).toBe('Pick 3 numbers for today');
    expect(h1(html('/all-states-lottery-results/'))).toBe('All states lottery results today');
    expect(h1(html('/3-digit-lottery/'))).toBe('3 digit lottery');
    expect(h1(html('/win-3-today/'))).toBe('Win 3 today: midday and evening');
    expect(require('fs').readFileSync(path.join(__dirname, '..', 'site', 'build.ts'), 'utf8')).toMatch(/\['pages', \[[^\]]*'guide'/);   // listed in the sitemap's pages group
  });
  it('"prediction" only as the searcher\'s question, with our answer after it', () => {
    for (const p of out.pages) {
      // the ruled definition ("…not a prediction.") is spared word for word, as the lint spares it
      // SEO-2 A: and the same question with the state's own game name, on its state page
      const t = [SEARCH_QUESTIONS[0], ...new Set(STREAMS.concat(PAGE_ONLY).map(s => predictionQuestion(s.game))), ...Object.values(VERBATIM), 'Analysis, not a prediction.' /* JOIN-PROOF-1: the scoring sheet's ruled last line */].reduce((x, v) => x.split(v).join(' '), visibleText(p.html));
      expect([p.path, /predict/i.test(t)]).toEqual([p.path, false]);
    }
    const t = visibleText(html('/pick-3-numbers-today/'));
    expect(t).toMatch(/Is there a Pick 3 prediction for today\? No\. Every combination is equally likely on every draw/);
    expect(lintText('x', 'body', 'Our prediction for today')).toEqual([expect.objectContaining({ rule: 'no-prediction' })]);
  });
});

describe('SEO-1 item 4: Cash 3 first', () => {
  it('Georgia, Mississippi, Arkansas and Tennessee: Cash 3 before Pick 3 in the title; Florida carries both names', () => {
    for (const c of ['GA', 'MS', 'AR', 'TN']) {
      const t = streamTitle(by(c));
      expect([c, /Cash 3/.test(t) && !/Pick 3/.test(t.split('Cash 3')[0])]).toEqual([c, true]);
    }
    const fl = visibleText(html('/florida/'));
    expect(fl).toContain('Also called Florida Pick 3 and Florida Cash 3.');
  });
});

describe('SEO-1 item 5: never the results site\'s name', () => {
  it('in no built page, and the lint blocks it', () => {
    for (const p of out.pages) expect([p.path, /lottery\s*post/i.test(visibleText(p.html) + p.title + p.description)]).toEqual([p.path, false]);
    expect(lintText('x', 'body', 'as seen on Lottery Post')).toEqual([expect.objectContaining({ rule: 'no-results-site-name' })]);
  });
  it('"Win 3" and "Pick Three" pass only as the searched names', () => {
    expect(lintText('x', 'body', 'Win 3 Evening and Virginia Lottery Pick Three')).toEqual([]);
    expect(lintText('x', 'body', 'win big today')).toEqual([expect.objectContaining({ rule: 'no-win' })]);
  });
  it('leadOf falls back to the state and its game for unlisted states', () => expect(leadOf(by('AR'))).toBe('Arkansas Cash 3'));
});

describe('SEO-1 FIX-1 and FIX-2 (Ledger 12/17 2:24 AM)', () => {
  const PATHS = ['/pick-3-numbers-today/', '/all-states-lottery-results/', '/3-digit-lottery/', '/win-3-today/'];
  const pagesOf = (b: ReturnType<typeof buildSite>) => PATHS.map(p => [p, b.pages.find(x => x.path === p)!.html] as const);
  const build = (open: boolean) => buildSite({ now: new Date('2026-12-13T17:00:00Z'), fixtures: withResults(), proWeek: { open, ends_at: null } });
  const card = (h: string) => h.slice(h.indexOf('<section class="bc" data-card'), h.indexOf('<table class="res lat">'));
  const check = (h: string, open: boolean) => {
    const c = card(h);
    const door = c.indexOf(open ? '>Get 7 days of Pro free</a>' : '>Create a free account</a>'), fb = c.indexOf('>Join the free group on Facebook</a>');
    expect(door > 0 && door < fb).toBe(true);
    expect((c.match(/class="btn"/g) ?? []).length).toBe(1);                                     // one filled button
    expect((c.match(/Join the free group on Facebook<\/a>/g) ?? []).length).toBe(1);
    expect(c).not.toMatch(/class="btn"[^>]*facebook\.com/);
    expect(c.includes('No card. Ends by itself after 7 days.')).toBe(open);
    expect(/Pro free/.test(c)).toBe(open);
  };
  it('the logo every page asks for is a file the build ships', () => {
    const imgs = new Set(out.pages.flatMap(p => [...p.html.matchAll(/<img[^>]* src="\/([^"]+)"/g)].map(m => m[1])));
    expect(imgs.has('anchor.jpg')).toBe(true);
    for (const i of imgs) expect([i, i in out.files || (i in out.assets && fs.existsSync(out.assets[i]))]).toEqual([i, true]);
  });
  it.each([true, false])('offer window open = %s: the door to the web app first, the Facebook group second', open => {
    const b = build(open);
    expect(b.findings).toEqual([]);
    for (const [, h] of pagesOf(b)) check(h, open);
  });
  it('with the email box open, the door stays the one filled button', () => {
    const was = process.env.SITE_TURNSTILE_SITE_KEY; process.env.SITE_TURNSTILE_SITE_KEY = '0x4AAAAAAASAMPLESAMPLE00';
    try { const b = build(true); expect(b.findings).toEqual([]); for (const [, h] of pagesOf(b)) { check(h, true); expect(card(h)).toContain('data-lead='); } }
    finally { if (was === undefined) delete process.env.SITE_TURNSTILE_SITE_KEY; else process.env.SITE_TURNSTILE_SITE_KEY = was; }
  });
});
