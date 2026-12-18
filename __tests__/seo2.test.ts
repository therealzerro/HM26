/** SEO-2 (Ledger 12/17 9:55 PM ET), part A: the state page's draw schedule, questions with markup, and links. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { buildSite } from '@/site/build';
import { DRAW_TIMES, READ_ON, scheduleRows, scheduleSource } from '@/site/drawTimes';
import { predictionQuestion } from '@/site/keywords';
import { VERBATIM, visibleText } from '@/site/lint';
import { NEIGHBORS, PAGE_ONLY, STREAMS } from '@/site/streams';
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
  it('a state with no time on file names its draws and says the times are not on file; no time is made up', () => {
    for (const code of ['NC', 'TN', 'NY']) {
      expect(DRAW_TIMES[code]).toBeUndefined(); expect(scheduleRows(code)).toEqual([]);
      const h = html(`/${by(code).slug}/`), t = visibleText(h.slice(h.indexOf('<h2 id="schedule">'), h.indexOf('<nav class="jump"')));
      expect([code, t.includes('The times of the draws are not on file here.'), /\d{1,2}:\d\d|\d ?[ap]\.?m/i.test(t)]).toEqual([code, true, false]);
    }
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
    expect(t).toContain('Where does the HitMaster record start? On April 9, 2026.');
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
