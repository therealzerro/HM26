/** SEO-2 (Ledger 12/17 9:55 PM ET), part A: the state page's draw schedule, questions with markup, and links. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { buildSite } from '@/site/build';
import { DRAW_TIMES, HAND_TIMES, READ_ON, byHand, nextDraw, scheduleRows, scheduleSource, timeAnswer } from '@/site/drawTimes';
import { predictionQuestion } from '@/site/keywords';
import { PART_MIN_DAYS, PART_STATES, partsOf } from '@/site/render';
import { VERBATIM, visibleText } from '@/site/lint';
import { NEIGHBORS, PAGE_ONLY, STREAMS } from '@/site/streams';
import { OG_SITE_LINE, ogFile, ogLine, ogSiteFile } from '@/site/og';
import { crawl, sampleSite } from '../scripts/seo-report';
import { maxFor } from '@/lib/resultGuard';

const fixtures = path.join(__dirname, '..', 'site', 'fixtures', 'sample.json');
function withResults(days = 40): string {
  const raw = JSON.parse(fs.readFileSync(fixtures, 'utf8'));
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  raw.results = STREAMS.flatMap(st => Array.from({ length: days }, (_, i) => st.sessions.flatMap(session => Array.from({ length: maxFor(st.code, session) }, (_x, n) =>
    ({ jurisdiction: st.code, game: st.game, date_et: new Date(Date.UTC(2026, 11, 13) - i * 86400000).toISOString().slice(0, 10), session, result_digits: String(Math.floor(rnd() * 1000)).padStart(3, '0'), comboset_sorted: '', checked: false, draw_no: n + 1 })))).flat());
  raw.streams = STREAMS.map(st => ({ jurisdiction: st.code, checked_through: null, last_import_at: '2026-12-13T21:18:00Z' }));
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'seo2-')), 'f.json'); fs.writeFileSync(f, JSON.stringify(raw)); return f;
}
const out = buildSite({ now: new Date('2026-12-13T17:00:00Z'), fixtures: withResults() });
const html = (p: string) => out.pages.find(x => x.path === p)!.html;
const ld = (h: string): any[] => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(h)![1]);
const by = (c: string) => STREAMS.find(s => s.code === c)!;

describe('SEO-2 A: the draw schedule, above the archive', () => {
  it('the build is clean', () => { expect(out.findings).toEqual([]); });
  it('a state with times on file: each draw, its time as the lottery writes it, its days where the lottery states them', () => {
    const ga = html('/georgia/'), t = visibleText(ga.slice(ga.indexOf('<h2 id="schedule">'), ga.indexOf('<nav class="jump"')));
    expect(t).toContain('Georgia Lottery Cash 3 draw schedule');
    for (const d of DRAW_TIMES.GA.draws) { expect(t).toContain(d.name); expect(t).toContain(`${d.at} ET`); }
    expect(t).toContain('every day');
    expect(t).toContain(`Times as written on galottery.com, read ${new Date(READ_ON + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}.`);
    expect(ga.indexOf('<h2 id="schedule">')).toBeLessThan(ga.indexOf('<h2 id="results"'));
    expect(ga.indexOf('<h2 id="schedule">')).toBeGreaterThan(ga.indexOf('class="rcs"'));   // the latest result comes first
    // Florida's lottery states no days: no empty column
    const fl = html('/florida/'); expect(fl.slice(fl.indexOf('<h2 id="schedule">'), fl.indexOf('<nav class="jump"'))).not.toContain('Days');
  });
  it('no cutoff is on file, so none is shown and the page says so; the lottery is named as not affiliated', () => {
    for (const s of STREAMS) {
      const h = html(`/${s.slug}/`); if (!h.includes('<h2 id="schedule">')) continue;
      const t = visibleText(h.slice(h.indexOf('<h2 id="schedule">'), h.indexOf('<nav class="jump"')));
      expect([s.code, t.includes('The cutoff to buy a ticket for each draw is set by the lottery and is not listed here.')]).toEqual([s.code, true]);
      expect([s.code, t.includes('not affiliated with or endorsed by any state or provincial lottery')]).toEqual([s.code, true]);
      expect([s.code, /sales close|closes at|cut-?off (is|at) \d|minutes before/i.test(t)]).toEqual([s.code, false]);
    }
  });
  it('NC, TN and NY: times typed by the operator, in the schedule only, marked as entered by hand (Ledger 12/18 12:45 AM)', () => {
    expect(Object.keys(HAND_TIMES).sort()).toEqual(['NC', 'NY', 'TN']);
    expect(scheduleRows('NC')).toEqual([{ name: 'Daytime', time: '3:00 p.m. ET', days: 'daily' }, { name: 'Evening', time: '11:22 p.m. ET', days: 'daily' }]);
    expect(scheduleRows('TN').map(r => `${r.name} ${r.time} ${r.days}`)).toEqual(['Morning 9:28 a.m. CT Monday to Saturday', 'Midday 12:28 p.m. CT Monday to Saturday', 'Evening 6:28 p.m. CT daily']);
    expect(scheduleRows('NY').map(r => `${r.name} ${r.time}`)).toEqual(['Midday 2:30 p.m. ET', 'Evening 10:30 p.m. ET']);
    for (const code of ['NC', 'TN', 'NY']) {
      // nothing else reads them: not the read-from-the-lottery table, not "next draw", not the time answer
      expect(DRAW_TIMES[code]).toBeUndefined(); expect(byHand(code)).toBe(true); expect(timeAnswer(code)).toBe(''); expect(nextDraw(by(code), new Date('2026-12-18T15:00:00Z'))).toBeNull();
      const h = html(`/${by(code).slug}/`), t = visibleText(h.slice(h.indexOf('<h2 id="schedule">'), h.indexOf('<nav class="jump"')));
      expect([code, t.includes("Times entered by hand on December 18, 2026, not read from the lottery's page. The lottery's own site is the authority."), t.includes('Times as written on')]).toEqual([code, true, false]);
      expect([code, /sales (stop|close)|2:45|11:00/i.test(t)]).toEqual([code, false]);   // the NC cutoff note is held, not shown
    }
    expect(byHand('GA')).toBe(false);
    // three draws in Tennessee's schedule, and still no "morning" page
    expect(out.pages.some(p => p.path.includes('/tennessee/morning'))).toBe(false);
    expect(scheduleRows('IN').map(r => [r.name, r.time === null])).toEqual([['Evening', false], ['Midday', true]]);
    expect(scheduleSource('KY')).toBe('kylottery.com');
    expect(visibleText(html('/ohio/'))).toContain('Saturday: between 7:30 p.m. and 8:00 p.m.');
  });
});

describe('SEO-2 A: the questions, with markup', () => {
  it('the markup holds exactly the questions the page shows, on state pages only', () => {
    for (const s of STREAMS) {
      const h = html(`/${s.slug}/`), faq = ld(h).find(x => x['@type'] === 'FAQPage');
      expect([s.code, !!faq]).toEqual([s.code, true]);
      const shown = [...h.slice(h.indexOf('<h2 id="questions">')).matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>\n<p>([\s\S]*?)<\/p>/g)].map(m => [visibleText(m[1]), visibleText(m[2]).replace(/\s+([,.])/g, '$1')]);   // a link's closing tag leaves a space before the comma
      expect(faq.mainEntity.map((q: any) => [visibleText(q.name), visibleText(q.acceptedAnswer.text)])).toEqual(shown);
      expect(faq.mainEntity.every((q: any) => !/<|>/.test(q.acceptedAnswer.text))).toBe(true);
    }
    for (const p of out.pages.filter(x => x.type !== 'state')) expect([p.path, p.html.includes('"FAQPage"')]).toEqual([p.path, false]);
  });
  it('straight and box, where the record starts, and the searcher\'s own question with the standing answer', () => {
    const t = visibleText(html('/georgia/'));
    expect(t).toContain('How do straight and box work in Cash 3? Straight: your three digits in the exact order drawn. Box: the same three digits in any order.');
    expect(t).toContain('How far back does the HitMaster record go? The record holds the full history');
    expect(t).toContain('Is there a Cash 3 prediction for today? No. Every combination is equally likely on every draw, and nobody can tell which one will come up.');
  });
  it('"prediction" is nowhere on a state page but that question and the ruled definition', () => {
    const spared = [...new Set([...STREAMS, ...PAGE_ONLY].map(s => predictionQuestion(s.game))), ...Object.values(VERBATIM)];
    for (const s of STREAMS) expect([s.code, /predict/i.test(spared.reduce((x, v) => x.split(v).join(' '), visibleText(html(`/${s.slug}/`))))]).toEqual([s.code, false]);
  });
});

describe('SEO-2 A: links', () => {
  it('the neighbour table is two-way and names only streams we hold', () => {
    const codes = new Set([...STREAMS, ...PAGE_ONLY].map(s => s.code));
    for (const [a, list] of Object.entries(NEIGHBORS)) { expect([a, codes.has(a)]).toEqual([a, true]); for (const b of list) expect([a, b, codes.has(b), NEIGHBORS[b]?.includes(a)]).toEqual([a, b, true, true]); }
    for (const c of codes) expect([c, !!NEIGHBORS[c]]).toEqual([c, true]);
  });
  it('a state page links its neighbours and the search pages, and every link leads to a page of the build', () => {
    const nc = html('/north-carolina/');
    expect(nc).toMatch(/Nearby: <a href="\/south-carolina\/">South Carolina Pick 3<\/a> &middot; <a href="\/virginia\/">/);
    for (const href of ['/pick-3-numbers-today/', '/all-states-lottery-results/', '/3-digit-lottery/']) expect(nc).toContain(`<a href="${href}">`);
    expect(nc).not.toContain('href="/win-3-today/"'); expect(html('/new-york/')).toContain('<a href="/win-3-today/">');
    const paths = new Set(out.pages.map(p => p.path));
    for (const s of STREAMS) for (const m of html(`/${s.slug}/`).matchAll(/<a href="(\/[a-z0-9-]+\/)"/g)) expect([s.code, m[1], paths.has(m[1])]).toEqual([s.code, m[1], true]);
  });
});

describe('SEO-2 B: one page for each part of the day, in the listed states', () => {
  const parts = out.pages.filter(p => p.type === 'statepart');
  it('eleven states, two parts each, and nobody else', () => {
    expect([...PART_STATES]).toEqual(['GA', 'NC', 'SC', 'TN', 'KY', 'VA', 'OH', 'FL', 'TX', 'NJ', 'NY']);
    expect(parts.length).toBe(22);
    for (const p of parts) expect([p.path, PART_STATES.some(c => p.path.startsWith(`/${by(c).slug}/`))]).toEqual([p.path, true]);
    expect(parts.map(p => p.path)).toEqual(expect.arrayContaining(['/north-carolina/day/', '/north-carolina/evening/', '/georgia/midday/', '/georgia/evening/', '/virginia/day/', '/virginia/night/', '/new-york/midday/']));
  });
  it('the phrase leads the title and the first line; titles are 60 or fewer and no two are the same', () => {
    const nc = html('/north-carolina/evening/');
    expect(out.pages.find(p => p.path === '/north-carolina/evening/')!.title).toBe('NC Pick 3 Evening Results Today and the Last 30 Draws');
    expect(nc).toContain('<h1>NC Pick 3 Evening results today</h1>');
    expect(html('/north-carolina/day/')).toContain('<h1>NC Pick 3 Day results today</h1>');
    expect(html('/georgia/midday/')).toContain('<h1>GA Cash 3 Midday results today</h1>');
    for (const p of parts) { expect([p.path, p.title.length <= 60, p.description.length <= 155]).toEqual([p.path, true, true]); }
    const titles = out.pages.filter(p => p.index).map(p => p.title); expect(new Set(titles).size).toBe(titles.length);
  });
  it('the latest result of that part, its last 30 draw days (7 open), the schedule, one board card, its own address and breadcrumb', () => {
    for (const p of parts) {
      const h = p.html;
      expect([p.path, (h.match(/<div class="rc">/g) ?? []).length, (h.match(/data-card/g) ?? []).length >= 1, h.includes('<h2 id="schedule">')]).toEqual([p.path, 1, true, true]);
      const rows = [...h.slice(h.indexOf('<div id="rs">'), h.indexOf('</table>', h.indexOf('<div id="rs">'))).matchAll(/<tr( class="x mg")?><th scope="row">/g)];
      expect([p.path, rows.length, rows.filter(r => !r[1]).length]).toEqual([p.path, 30, 7]);
      expect(h).toContain(`<link rel="canonical" href="https://hitmasterzk.com${p.path}">`);
      const crumb = ld(h).find(x => x['@type'] === 'BreadcrumbList'); expect(crumb.itemListElement.length).toBe(3);
      expect([p.path, h.includes('"FAQPage"')]).toEqual([p.path, false]);
    }
  });
  it('a three- or four-draw state says how its draws are grouped, and no row carries a draw name', () => {
    expect(visibleText(html('/texas/evening/'))).toContain('The Texas Lottery holds four Pick 3 draws a day: Morning, Day, Evening and Night. This page groups them into midday and evening.');
    expect(visibleText(html('/georgia/evening/'))).toContain('Georgia holds more than one draw in this part of the day. Each result is shown.');
  });
  it('no thin page: a part with fewer than seven draw days has none; a state not listed has none', () => {
    const rows = (code: string, z: 'midday' | 'evening', days: number) => Array.from({ length: days }, (_, i) => ({ jurisdiction: code, game: 'Pick 3', date_et: `2026-12-${String(i + 1).padStart(2, '0')}`, session: z, result_digits: '123', comboset_sorted: '123', checked: false, draw_no: 1 })) as never[];
    expect(partsOf(by('NC'), [...rows('NC', 'midday', PART_MIN_DAYS - 1), ...rows('NC', 'evening', PART_MIN_DAYS)])).toEqual(['evening']);
    expect(partsOf(by('NC'), [])).toEqual([]);
    expect(partsOf(by('PA'), [...rows('PA', 'midday', 30), ...rows('PA', 'evening', 30)])).toEqual([]);
    expect(partsOf(by('MN'), rows('MN', 'evening', 30))).toEqual([]);
  });
  it('the state page links its parts, each part links back and to the other, and the pages are in the sitemap', () => {
    expect(html('/north-carolina/')).toContain('By part of the day: <a href="/north-carolina/day/">NC Pick 3 Day</a> &middot; <a href="/north-carolina/evening/">NC Pick 3 Evening</a>');
    expect(html('/pennsylvania/')).not.toContain('By part of the day');
    const e = html('/north-carolina/evening/'); expect(e).toContain('<a href="/north-carolina/">'); expect(e).toContain('<a href="/north-carolina/day/">NC Pick 3 Day</a>');
    const live = buildSite({ now: new Date('2026-12-13T17:00:00Z'), fixtures: withResults(), index: true });
    expect(live.files['sitemap-states.xml']).toContain('<loc>https://hitmasterzk.com/north-carolina/evening/</loc>');
    const paths = new Set(out.pages.map(p => p.path));
    for (const p of parts) for (const m of p.html.matchAll(/<a href="(\/[a-z0-9/-]+\/)(?:#[a-z0-9]+)?"/g)) expect([p.path, m[1], paths.has(m[1])]).toEqual([p.path, m[1], true]);
  });
  it('WTP-RULE-1 and the site laws hold on the new pages', () => {
    for (const p of parts) expect([p.path, /where to play|guarantee|jackpot|payout/i.test(visibleText(p.html))]).toEqual([p.path, false]);
  });
});

describe('SEO-2 C: share pictures, the sitemap and what a crawler meets', () => {
  it('every state has its own share picture, 1200 by 630, and its pages name it; no other page does', () => {
    for (const s of [...STREAMS, ...PAGE_ONLY]) {
      const f = ogFile(s); expect([s.code, fs.existsSync(f)]).toEqual([s.code, true]);
      const b = fs.readFileSync(f); expect([s.code, b.readUInt32BE(0), b.readUInt32BE(16), b.readUInt32BE(20), b.length < 80 * 1024]).toEqual([s.code, 0x89504e47, 1200, 630, true]);
    }
    for (const s of STREAMS) {
      const h = html(`/${s.slug}/`);
      expect(h).toContain(`<meta property="og:image" content="https://hitmasterzk.com/og/${s.slug}.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">`);
      expect([s.code, out.assets[`og/${s.slug}.png`] === ogFile(s)]).toEqual([s.code, true]);
    }
    expect(html('/north-carolina/evening/')).toContain('content="https://hitmasterzk.com/og/north-carolina.png"');
    for (const p of out.pages.filter(x => x.type !== 'state' && x.type !== 'statepart')) expect([p.path, p.html.includes('<meta property="og:image" content="https://hitmasterzk.com/og.png"><meta property="og:image:width" content="1200">'), p.html.includes('/og/'), p.html.includes('og.svg')]).toEqual([p.path, true, false, false]);
    // the picture's one line: no number, no count, no claim, and nothing of WTP-RULE-1
    expect(ogLine(by('NC'))).toBe('North Carolina Pick 3 results and draw history.');
    for (const s of STREAMS) expect([s.code, /where to play|win\b|predict|updated|every draw/i.test(ogLine(s))]).toEqual([s.code, false]);
    // the general picture is a PNG of the same size (Facebook, X and iMessage draw no SVG), and the old file stays for links shared before
    const g = fs.readFileSync(ogSiteFile()); expect([g.readUInt32BE(0), g.readUInt32BE(16), g.readUInt32BE(20), g.length < 80 * 1024]).toEqual([0x89504e47, 1200, 630, true]);
    expect(out.assets['og.png']).toBe(ogSiteFile()); expect(out.files['og.svg']).toContain(OG_SITE_LINE);
  });
  it('a sitemap date is the day that page\'s own data last changed: a state page and its parts carry the state\'s last import', () => {
    const live = buildSite({ now: new Date('2026-12-13T17:00:00Z'), fixtures: withResults(), index: true });
    const map = live.files['sitemap-states.xml'];
    for (const p of ['/north-carolina/', '/north-carolina/evening/', '/georgia/midday/']) expect(map).toContain(`<loc>https://hitmasterzk.com${p}</loc><lastmod>2026-12-13T21:18:00.000Z</lastmod>`);
    expect((map.match(/<url>/g) ?? []).length).toBe((map.match(/<lastmod>/g) ?? []).length);
  });
  it('the crawler report has no hard finding on a full build', () => {
    const r = crawl(sampleSite());
    expect([r.sitemapNoPage, r.indexableNotInSitemap, r.noindexInSitemap, r.dupTitles, r.dupDescriptions, r.orphans, r.deadLinks, r.canonicalOff, r.h1Off, r.heavy]).toEqual([[], [], [], [], [], [], [], [], [], []]);
    expect(r.noLastmod).toBe(0); expect(r.inSitemap).toBe(r.indexable);
  });
});
