/** JOIN-PROOF-1 (Ledger 12/18 7:25 PM, 7:40 PM): the public record, its state pages, the join page's proof card and the rules around them. */
import fs from 'fs'; import path from 'path';
process.env.SITE_TURNSTILE_SITE_KEY = process.env.JOIN_TURNSTILE_SITE_KEY = process.env.JOIN_LOGIN_TURNSTILE_SITE_KEY = 'sample000000000000000000';
import { buildSite } from '../site/build';
import { visibleText } from '../site/lint';
import { STREAMS } from '../site/streams';
import { buildJoin } from '../join/build';
import { lintCode } from '../join/lint';
import { JOIN } from '../join/config';
import { GA_EVENTS, TAG_STATIC_JS } from '../constants/analytics';
import { RECORD_COUNT_WORDS } from '../constants/recordCopy';
import { EXACT, LATE, NONE, NOW, TODAY, ago, recordSampleFile, six } from '../scripts/record-sample';

const r = buildSite({ now: NOW, fixtures: recordSampleFile(), index: true }), page = (p: string) => r.pages.find(x => x.path === p)!.html;
/** the full cards of each day on a page, as its row opens them */
const days = (h: string) => [...h.matchAll(/<section class="rd"(?: data-board="allday:([\d-]+)")?>([\s\S]*?)<\/section>/g)].map(m => ({ date: m[1], html: m[2] }));
const all = page('/record/'), fl = page('/record/florida/'), J = buildJoin({ proWeek: true });

describe('/record/', () => {
  it('builds clean: 30 days, newest first, six cards each with its score and no place', () => {
    expect(r.findings).toEqual([]);
    const d = days(all); expect(d).toHaveLength(30); expect(d[0].date).toBe(EXACT);
    for (const x of d.filter(y => y.date)) { expect(x.html.match(/<li/g)).toHaveLength(6); expect(x.html.match(/<u>ZK6 \d+<\/u>/g)).toHaveLength(6); expect(x.html).not.toMatch(/1st|2nd|3rd|[4-6]th<|#[1-6]</); }
  });
  it('a match carries its place and kind; a miss carries no words on screen; exact wins over any order', () => {
    const y = days(all)[0].html;
    expect(y).toContain('<li class="x">'); expect(y).toContain('<p>Straight · Florida Midday and more</p>'); expect(y).toContain('<p>Box · Georgia Evening</p>');
    for (const m of y.matchAll(/<li>([\s\S]*?)<\/li>/g)) { expect(m[1]).toContain('<em class="vh">no match</em>'); expect(m[1]).not.toContain('<p>'); }
  });
  it("today's board is nowhere in it, nor in the public file", () => {
    for (const body of [all, fl, page('/record/florida/2/'), r.files['proof.json']]) { expect(body.replace(/<(?:script|meta|link)[^>]*>/g, '')).not.toContain(`allday:${TODAY}`); }
    expect(days(all)[0].date).toBe(EXACT); const p0 = JSON.parse(r.files['proof.json']); expect(p0.t.map((t: string[]) => t[0])).not.toEqual(six(0));
  });
  it('a late board is shown with its marks and says nothing about the first draw; a day with no board says so', () => {
    const late = days(all).find(x => x.date === LATE)!.html;
    expect(late.match(/<li/g)).toHaveLength(6); expect(late).not.toMatch(/before/i); expect(days(all)[0].html).toContain('Scored before the first draw.');
    expect(days(all).filter(x => !x.date)).toHaveLength(1); expect(all).toContain('No board was posted this day.');
    expect(r.files['record/days.json']).toBeUndefined();   // RECORD-2 Part 4: earlier days are pages, not a file a script draws from
  });
  it('no count, rate or run anywhere, in either mode; the build stops on one', () => {
    for (const p of r.pages.filter(x => x.path.startsWith('/record/'))) expect([p.path, visibleText(p.html).match(RECORD_COUNT_WORDS)]).toEqual([p.path, null]);
    for (const bad of ['5 of 6', 'two out of six', '80%', 'win rate', 'a streak', '12 matches']) expect(bad.match(RECORD_COUNT_WORDS)).not.toBeNull();
  });
  it('a page for every state, each with its own title, in the sitemap, under 60 KB, wearing the blue stamp', () => {
    for (const s of STREAMS) { const h = page(`/record/${s.slug}/`); expect(Buffer.byteLength(h)).toBeLessThan(60 * 1024); expect(h).toContain('ZK30 State Mode · coming soon'); expect(r.files['sitemap-pages.xml']).toContain(`/record/${s.slug}/</loc>`); }
    for (const h of [all, fl, page('/'), page('/pro/')]) expect(h.match(/data-zk=/g)).toHaveLength(1); expect(r.files['sitemap-pages.xml']).toContain('/record/</loc>'); expect(Buffer.byteLength(all)).toBeLessThan(60 * 1024);
  });
  it('state mode lights that state only', () => {
    for (const m of fl.matchAll(/<p>((?:Straight|Box) · [^<]*)<\/p>/g)) expect(m[1]).toMatch(/Florida/);
  });
  it('one door, to the join page with ?src=record, at the top and in the bottom bar', () => {
    expect([...all.matchAll(/<a [^>]*data-jr[^>]*>/g)]).toHaveLength(2); for (const m of all.matchAll(/<a [^>]*data-jr[^>]*>/g)) expect(m[0]).toContain('href="https://join.hitmasterzk.com/?src=record"');
    expect(all).toMatch(/<div class="sticky" hidden><a class="btn" data-jr[^>]*>Get today's six free<\/a><\/div>/);
  });
  it('home and every state page carry the small link by the board', () => {
    for (const p of ['/', ...STREAMS.map(s => `/${s.slug}/`)]) expect([p, page(p).includes('<a class="lnk" href="/record/">See the full record</a>')]).toEqual([p, true]);
  });
});

describe('the live shape: 45 days in the main rows, the whole history beside them', () => {
  const raw = JSON.parse(fs.readFileSync(recordSampleFile(), 'utf8')), keep = <T extends { slate_date: string }>(x: T[]) => x.filter(y => y.slate_date >= ago(45));
  const made = (days: object[]) => { const f = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'record-live-')), 'live.json');
    fs.writeFileSync(f, JSON.stringify({ ...raw, boards: keep(raw.boards), matches: keep(raw.matches), days: keep(raw.days), history: { boards: raw.boards, matches: raw.matches, days } })); return buildSite({ now: NOW, fixtures: f, index: true }); };
  it('builds (the 12/18 8:46 PM deploy was stopped here) and every earlier day is on the record', () => {
    const b = made(raw.days); expect(b.findings).toEqual([]); const rec = (x: typeof r) => x.pages.filter(y => y.path.startsWith('/record/')).map(y => y.path); expect(rec(b)).toEqual(rec(r)); const old = (x: typeof r) => x.pages.find(y => y.path === '/record/florida/3/')!.html; expect(visibleText(old(b))).toBe(visibleText(old(r)));
  });
  it('an earlier day that is not graded still shows none of its numbers', () => {
    const d = ago(80), b = made(raw.days.map((x: { slate_date: string }) => x.slate_date === d ? { ...x, graded_final: false } : x)); expect(b.findings).toEqual([]);
    for (const x of b.pages.filter(y => y.path.startsWith('/record/florida/'))) expect(x.html).not.toContain(`allday:${d}`);
  });
});

describe('the join page card', () => {
  const h = J.files['index.html'];
  it('stands under the account button and above the email list, with the ruled words', () => {
    expect(J.findings).toEqual([]);
    const at = ['<a class="btn" data-acc', 'class="pf"', '<div class="alt">'].map(x => h.indexOf(x)); expect(at).toEqual([...at].sort((a, b) => a - b)); expect(at[0]).toBeGreaterThan(0);
    for (const t of ["Yesterday's six, put to the test", 'Scored before the first draw. Checked against every Pick 3 draw in 42 states and provinces.', 'Every number is weighed on four measures before it makes the board.', 'See the full record', "How it's scored", 'Analysis, not a prediction.']) expect(h).toContain(t);
  });
  it('carries the record link and its file once each; any other address of ours still stops the build', () => {
    expect(h.split(JOIN.record)).toHaveLength(2); expect(h.split(JOIN.proof)).toHaveLength(2);
    for (const f of ['login/index.html', 'privacy/index.html']) expect(J.files[f]).not.toContain(JOIN.record);
    const rules = (f: string, s: string) => lintCode(f, s).map(x => x.rule);
    expect(rules('index.html', `<a href="${JOIN.record}">`)).toEqual([]); expect(rules('login/index.html', `<a href="${JOIN.record}">`)).toContain('no-main-site-or-app');
    expect(rules('index.html', `<a href="${JOIN.record}"><a href="${JOIN.record}">`)).toContain('no-main-site-or-app'); expect(rules('index.html', `<a href="${JOIN.record}&x=1">`)).toContain('no-main-site-or-app');
  });
  it('the file: the newest graded day, its six, its spotlight; the browser may ask that one host', () => {
    const j = JSON.parse(r.files['proof.json']); expect(j.d).toBe(EXACT); expect(j.on).toBe(1); expect(j.t.map((t: string[]) => t[0])).toEqual(six(1)); expect(j.s).toBe(`${six(1)[1]} came in exact order in Florida Midday.`);
    expect(r.files._headers).toMatch(/\/proof\.json\n {2}Access-Control-Allow-Origin: \*/); expect(J.files._headers).toContain("connect-src 'self' https://hitmasterzk.com;");
  });
});

describe('WTP-RULE-1: the yellow stamp is inside the app only', () => {
  it('no public file holds its words or imports them, and the public lint refuses them', () => {
    for (const body of [...Object.values(r.files), ...Object.values(J.files)]) expect(body).not.toMatch(/play all states|where to play/i);
    for (const dir of ['site', 'join']) for (const f of fs.readdirSync(path.join(__dirname, '..', dir)).filter(x => x.endsWith('.ts'))) expect([f, /recordStamp|wherePlay/.test(fs.readFileSync(path.join(__dirname, '..', dir, f), 'utf8'))]).toEqual([f, false]);
    const { lintText } = require('../site/lint'); expect(lintText('/x/', 'body', 'Play all states').map((x: { rule: string }) => x.rule)).toContain('no-where-to-play-public');
  });
  it('in the app: only while the link is set, Pro to the link, Free to the offer, never in a reel', () => {
    const s = fs.readFileSync(path.join(__dirname, '../components/member/MemberRecord.tsx'), 'utf8');
    expect(s).toContain('if (!where) return null;'); expect(s).toContain('if (pro) void Linking.openURL(where.url); else onFree();'); expect(s.split('<WherePlayStamp')).toHaveLength(2); const top = s.slice(s.indexOf('{capture ? null : ('), s.indexOf('{failed ? (')); expect(top).toContain('<WherePlayStamp pro={!!a?.pro} where={d.where}'); expect(top).toContain('<Zk30Stamp');
  });
});

it('the three events are the whole list of new ones, and each has its mark', () => {
  for (const e of ['record_view', 'record_join_click', 'join_proof_record_click']) { expect(GA_EVENTS).toContain(e); expect(TAG_STATIC_JS).toContain(`hmv('${e}')`); }
  expect(all).toContain('data-rk=""'); expect(J.files['index.html']).toContain('data-rec');
});
