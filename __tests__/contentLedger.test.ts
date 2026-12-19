/** CONTENT-LEDGER-1 parts B + C (Ledger 12/18 9:55 PM, amended 10:05 and 11:45 PM): the short links, the first source, and the card's sums. */
import fs from 'fs';
import path from 'path';
import { CODE_RE, POST_KINDS, PROFILE_LINKS, placesOf, postCode, postLink, readCode, redirectLines, type Room } from '../lib/social/postLink';
import { valveHits } from '../constants/searchSite';
import { SRC_JS, pageJs, SRC_PRIVACY } from '../site/render';
import { buildSite } from '../site/build';
import { FIRST_JS } from '../scripts/member-first-view';
import { rememberSrc, signUpSrc } from '../lib/webMember';
import { PRO_PRICE_USD, PRO_PRICE_CHANGE_DATE } from '../constants/proOffer';
import { FLASH, PRICE_STEPS, listedOn, payingDays } from '../supabase/functions/_shared/proPrice';
import { KIND_CODES, PLACES, PROFILES, contentView, money, readTag } from '../console/content';
import { COPY as C } from '../console/copy';
import { INDEXNOW_KEY } from '../constants/indexNow';
import { changed, readMap } from '../scripts/indexnow';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const DAY = '2026-12-19';

describe('the short links', () => {
  it('one code per kind, room and day, and it reads back', () => {
    const seen = new Set<string>();
    for (const k of POST_KINDS) for (const r of [undefined, 'public_page', 'instagram', 'youtube'] as (Room | undefined)[]) {
      if (r === k.home) continue;
      if (k.only && r) { expect(postCode(k.kind, DAY, r)).toBeNull(); continue; }   // BRIEF-2: the two briefs are posted in their own room only
      const c = postCode(k.kind, DAY, r)!; expect(c).toMatch(CODE_RE); expect(c.length).toBeLessThanOrEqual(24); expect(seen.has(c)).toBe(false); seen.add(c);
      expect(readCode(c)).toEqual({ kind: k.kind, room: r ?? k.home, mmdd: '12-19' });
    }
    expect(postLink('hitmasterzk.com', 'allday_free', DAY)).toBe('hitmasterzk.com/af1219'); expect(postLink('hitmasterzk.com', 'something_new', DAY)).toBe('hitmasterzk.com');
  });
  it('each address opens the home page with the four tags and the source, under the host\'s limit of 2,000', () => {
    const site = redirectLines({ today: DAY, back: 56, ahead: 14, pro: false, to: '/' }), app = redirectLines({ today: DAY, back: 60, ahead: 304, pro: true, to: '/' });
    expect(site).toContain('/af1219 /?src=af1219&utm_source=facebook&utm_medium=free_group&utm_campaign=allday_free&utm_content=2026-12-19 302');
    expect(site).toContain('/rx1219 /?src=rx1219&utm_source=facebook&utm_medium=free_group&utm_campaign=record_public&utm_content=2026-12-19 302');
    expect(site).toContain('/awy1219 /?src=awy1219&utm_source=youtube&utm_medium=youtube&utm_campaign=allday_public&utm_content=2026-12-19 302');
    expect(app).toContain('/ap1219 /?src=ap1219&utm_source=facebook&utm_medium=pro_group&utm_campaign=allday_pro&utm_content=2026-12-19 302');
    for (const l of [site, app]) { expect(l.length).toBeLessThan(2000); expect(new Set(l.map(x => x.split(' ')[0])).size).toBe(l.length); }
    expect(site.join('').match(/utm_campaign=\w+_pro&/g)!.every(x => x === 'utm_campaign=brief_pro&')).toBe(true);   // BRIEF-2: the one Pro code the site answers
    for (const l of [site, app]) expect(l).toContain('/bp1219 /?src=bp1219&utm_source=facebook&utm_medium=pro_group&utm_campaign=brief_pro&utm_content=2026-12-19 302');
  });
  it('a caption may carry the code and no other path', () => {
    const left = (t: string) => valveHits(t, false, true).length;
    expect(left('Sign in.\nhitmasterzk.com/af1219')).toBe(0);
    for (const bad of ['hitmasterzk.com/today/', 'hitmasterzk.com/af12191', 'hitmasterzk.com/af1219/x', 'hitmasterzk.com/zz1219', 'hitmasterzk.com/af1219?x=1']) expect([bad, left(`Sign in.\n${bad}`) > 0]).toEqual([bad, true]);
  });
  it('the site build writes them, and no page of ours has such an address', () => {
    const b = buildSite({ fixtures: path.join(__dirname, '..', 'site', 'fixtures', 'sample.json'), samples: true });
    expect(b.files['_redirects'].split('\n').filter(Boolean).length).toBeGreaterThan(1800);
    expect(b.pages.filter(p => CODE_RE.test(p.path.replace(/\//g, '')))).toEqual([]);
    expect(b.files[`${INDEXNOW_KEY}.txt`]).toBe(INDEXNOW_KEY);
    expect(b.pages.find(p => p.path === '/privacy/')!.html).toContain(SRC_PRIVACY.slice(0, 60));
  });
});

describe('the first source', () => {
  const run = (search: string, kept: Record<string, string>, nav: Record<string, unknown> = {}) => {
    const links = ['https://join.hitmasterzk.com/?src=record', 'https://app.hitmasterzk.com/sign-in'].map(href => ({ href, getAttribute: () => '', setAttribute(_: string, v: string) { this.href = v; } }));
    const w: { hmSrc?: string } = {};
    new Function('window', 'document', 'navigator', 'location', 'localStorage', SRC_JS)(w, { querySelectorAll: () => links }, nav, { search }, { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => { kept[k] = v; } });
    return { src: w.hmSrc, links: links.map(l => l.href) };
  };
  it('is kept once and never overwritten; only an invite replaces it', () => {
    const kept: Record<string, string> = {};
    expect(run('?src=af1219', kept).src).toBe('af1219');
    const again = run('?src=rx1220&utm_source=facebook', kept); expect(again.src).toBe('af1219');
    expect(again.links).toEqual(['https://join.hitmasterzk.com/?src=af1219', 'https://app.hitmasterzk.com/sign-in?src=af1219']);
    expect(run('', kept).src).toBe('af1219'); expect(run('?src=inv_0a1b2c3d', kept).src).toBe('inv_0a1b2c3d');
  });
  it('lapses after 90 days; a page with no source changes no link; a utm-only link still has a name; a bad tag is dropped', () => {
    expect(run('?src=rx1220', { hm_src: `af0901|${Date.now() - 91 * 864e5}` }).src).toBe('rx1220');
    expect(run('', {})).toEqual({ src: undefined, links: ['https://join.hitmasterzk.com/?src=record', 'https://app.hitmasterzk.com/sign-in'] });
    expect(run('?utm_source=news&utm_medium=email', {}).src).toBe('news_email'); expect(run('?src=<b>', {}).src).toBeUndefined();
  });
  it('a browser that asks not to be tracked keeps nothing', () => {
    for (const nav of [{ globalPrivacyControl: true }, { doNotTrack: '1' }]) { const kept = {}; expect(run('?src=af1219', kept, nav).src).toBe('af1219'); expect(kept).toEqual({}); }
  });
  it('the email box sends the kept one first', () => { expect(pageJs()).toContain("src:window.hmSrc||src||g('data-mt')||null"); });
  it('the web app holds the same rule, and the hop to the sign-in page does not lose it', () => {
    const kept: Record<string, string> = {}; const was = (global as { window?: unknown }).window;
    (global as { window?: unknown }).window = { localStorage: { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => { kept[k] = v; } } };
    try { rememberSrc('ap1219'); rememberSrc('ep1220'); expect(signUpSrc()).toBe('ap1219'); rememberSrc('inv_0a1b2c3d'); expect(signUpSrc()).toBe('inv_0a1b2c3d'); } finally { (global as { window?: unknown }).window = was; }
    expect(FIRST_JS.indexOf("setItem('hm:signup-src'")).toBeGreaterThan(0); expect(FIRST_JS.indexOf("setItem('hm:signup-src'")).toBeLessThan(FIRST_JS.indexOf("l.replace('/sign-in'"));
    expect(() => new Function(FIRST_JS)).not.toThrow();
  });
  it('Google is sent the post\'s tags and nothing about a person', () => { expect(read('constants/analytics.ts')).toContain("['utm_source','utm_medium','utm_campaign','utm_content','src']"); });
});

describe('the Content to revenue card', () => {
  it('the console\'s own list of codes is the caption code\'s list', () => { expect(KIND_CODES).toEqual(Object.fromEntries(POST_KINDS.map(k => [k.code, [k.kind, k.home]])));
    expect(PLACES).toEqual(Object.fromEntries(POST_KINDS.filter(k => k.places).map(k => [k.kind, k.places]))); expect(Object.keys(PROFILES)).toEqual(PROFILE_LINKS.map(p => p.code));
    for (const k of POST_KINDS) for (const r of placesOf(k.kind)) expect(typeof C.content.room[r]).toBe('string'); });
  it('the price file: the last step is the offer\'s price and day', () => {
    expect(PRICE_STEPS[PRICE_STEPS.length - 1]).toEqual({ from: PRO_PRICE_CHANGE_DATE, usd: PRO_PRICE_USD }); expect(listedOn('2026-12-11')).toBe(PRICE_STEPS[1].usd);
  });
  it('the flash sale: until 1/17 or 5 members, whichever comes first; the stored price is never read', () => {
    const j = (day: string, n: number) => ({ day, price: 1, n }), two = (x: number) => Math.round(x * 100) / 100, S = FLASH.usd, P = PRO_PRICE_USD;
    expect((Date.parse(FLASH.through) - Date.parse(FLASH.from)) / 864e5).toBe(30); expect(new Date(FLASH.through + 'T12:00:00Z').getUTCDay()).toBe(0);
    expect(payingDays([j('2026-12-13', 1), j('2026-12-18', 3)])).toEqual([{ day: '2026-12-13', n: 1, usd: P, unknown: 0, sale: 0 }, { day: '2026-12-18', n: 3, usd: two(3 * S), unknown: 0, sale: 3 }]);
    expect(payingDays([j('2026-12-20', 2), j('2026-12-18', 4), j('2026-12-21', 1)]).map(d => d.usd)).toEqual([two(4 * S), two(S + P), P]);   // the sixth pays the usual price
    expect(payingDays([j('2027-01-17', 1), j('2027-01-18', 1)]).map(d => d.usd)).toEqual([S, P]);
    expect(payingDays([j('2026-03-01', 1)])[0]).toMatchObject({ usd: 0, unknown: 1 });
  });
  it('reads a tag back, the year included', () => {
    expect(readTag('afw1219', DAY)).toEqual({ room: 'public_page', kind: 'allday_free', day: DAY }); expect(readTag('rx1230', '2027-01-02').day).toBe('2026-12-30');
    expect(readTag('', DAY)).toEqual({ room: 'none' }); expect(readTag('record', DAY)).toEqual({ room: 'elsewhere' });
  });
  it('adds up: this week, the one before, rooms, days; every sign-up is in exactly one room', () => {
    const t = (day: string, tag: string, signups: number, accounts = 0, weeks = 0) => ({ day, tag, signups, accounts, weeks });
    const v = contentView({ from: '2026-12-06', to: DAY, roster_at: null, posts: [{ kind: 'allday_free', day: DAY, posted_at: null, target: null }, { kind: 'allday_pro', day: '2026-12-12', posted_at: null, target: null }],
      tags: [t(DAY, 'af1219', 3, 2, 1), t(DAY, 'afw1219', 1), t(DAY, '', 2), t(DAY, 'record', 1), t(DAY, 'vf1201', 1), t('2026-12-12', 'af1212', 9)],
      paying: [{ day: DAY, n: 2, usd: 0, unknown: 2 }, { day: '2026-12-12', n: 1, usd: 4, unknown: 0 }] });
    expect([v.now.from, v.now.posts, v.now.signups, v.now.accounts, v.now.weeks, v.now.n, v.now.unknown]).toEqual(['2026-12-13', 1, 8, 2, 1, 2, 2]);
    expect([v.before.from, v.before.to, v.before.posts, v.before.signups, v.before.usd]).toEqual(['2026-12-06', '2026-12-12', 1, 9, 4]);
    expect(v.rooms.reduce((n, r) => n + r.signups, 0)).toBe(8); expect(v.rooms.map(r => r.room)).toEqual(['free_group', 'public_page', 'elsewhere', 'none']);
    expect(v.posts[0]).toMatchObject({ kind: 'allday_free', room: 'free_group', signups: 3, weeks: 1 }); expect(v.posts.find(p => p.kind === 'allday_free' && p.room === 'public_page')).toMatchObject({ signups: 1 });   // the Page's code and the group's are two rows expect(v.posts.find(p => p.day === '2026-12-01')).toMatchObject({ kind: 'verify', signups: 1 });
    expect(v.days).toHaveLength(7); expect(v.days[0]).toMatchObject({ day: DAY, signups: 8 });
  });
  it('says what it does not know', () => {
    const w = C.content; expect(money({ n: 0, usd: 0, unknown: 0, sale: 0 }, w)).toBe('$0'); expect(money({ n: 2, usd: 0, unknown: 2, sale: 0 }, w)).toBe('price not known'); expect(money({ n: 3, usd: 8, unknown: 1, sale: 0 }, w)).toBe('$8.00 + 1 at a price not known');
    expect(w.labels.join(' ')).toMatch(/first post that brought the person.*by day, not by post/s);
  });
  it('only a Copy starts the list email: Save and Download never do (the operator, 12/19)', () => {
    const a = read('console/app.ts'); expect(a.match(/void teaser\(api, r, mailSaid, mailed, true\)/g)).toHaveLength(1); expect(a).not.toContain('pressed?'); expect(a.slice(a.indexOf('function saveControl('), a.indexOf('function briefCard('))).not.toMatch(/teaser\(/);
  });
});

describe('the sitemap\'s dates and IndexNow', () => {
  it('a number page has the time its own rows were stored, not the site\'s newest import', () => {
    const r = read('site/render.ts'); expect(r).toMatch(/type: 'number', updated: rowsAt\(any\)/); expect(r).toMatch(/type: 'date', updated: rowsAt\(rs\)/);
  });
  it('sends only what is new or later, never everything, and is off in the workflow', () => {
    const m = (xs: [string, string][]) => readMap(xs.map(([u, d]) => `<url><loc>https://hitmasterzk.com${u}</loc><lastmod>${d}</lastmod></url>`).join(''));
    expect(changed(m([['/a/', '2026-12-18'], ['/b/', '2026-12-18']]), m([['/a/', '2026-12-19'], ['/b/', '2026-12-18'], ['/c/', '2026-12-18']]))).toEqual(['https://hitmasterzk.com/a/', 'https://hitmasterzk.com/c/']);
    expect(changed(new Map(), m([['/a/', '2026-12-19']]))).toEqual([]); expect(INDEXNOW_KEY).toMatch(/^[a-f0-9]{32}$/);
    const y = read('.github/workflows/site-deploy.yml'); expect(y.match(/if: vars\.INDEXNOW_LIVE == '1'/g)).toHaveLength(2); expect(y.match(/indexnow\.ts/g)).toHaveLength(2); expect(y).not.toMatch(/INDEXNOW_LIVE: '?1/);
  });
});
