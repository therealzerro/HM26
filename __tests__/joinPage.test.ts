// MKT-109 (Ledger order 2026-12-15, Part 2) — the join host and its hard rules.
import { readFileSync } from 'fs';
import { join } from 'path';
import { buildJoin } from '../join/build';
import { COPY, JOIN } from '../join/config';
import { lintCode, lintPage, lintWords, readable } from '../join/lint';
import { formatSummary } from '../scripts/leads-summary';
import { CONSENT_VERSION } from '../supabase/functions/_shared/webLead';

const r = buildJoin();
const html = r.files['index.html'];
const text = readable(html);

describe('the join page', () => {
  it('builds lint clean, noindex, under 40 KB', () => {
    expect(r.findings).toEqual([]);
    expect(r.bytes).toBeLessThan(40 * 1024);
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(r.files['_headers']).toContain('X-Robots-Tag: noindex');
    expect(r.files['robots.txt']).toContain('Disallow: /');
    expect(r.files['sitemap.xml']).toBeUndefined();
  });
  it("carries Ledger's copy word for word", () => {
    expect(html).toContain('<title>HitMaster ZK6: get on the list for the daily board email</title>');
    expect(html).toContain('<h1>Get on the list for the daily board email.</h1>');
    for (const line of [
      'Six signals a day. Graded the same day across 42 states and provinces. Every match and every miss on the record.',
      'Email address', 'Your state or province (optional)', 'Put me on the list',
      'One email a day. Free. Unsubscribe any time. 18 and over.',
      'A signal is one of the six combinations HitMaster posts each day. It is an entry on the record, not a prediction. HitMaster does not claim its signals are more likely to draw than any other combination.',
      '18+ only. Not affiliated with or endorsed by any state or provincial gaming agency.',
      "You're on the list. Today's board is open now.", 'Log in free',
      'Open the free group',
    ]) expect(text).toContain(line);
    expect(html).toContain(`data-consent="${CONSENT_VERSION}"`);
  });
  it('links only to the free group (once, shown after submit) and to its own front, log-in and privacy pages', () => {
    const hrefs = [...html.matchAll(/<a\b[^>]*href="([^"]*)"/g)].map(m => m[1]);
    expect(hrefs.sort()).toEqual(['/', '/login/', '/login/', '/login/?mode=signin', '/privacy/', JOIN.freeGroup].sort());   // AUTH-ID-1: a way across for new and returning
    expect(html).toMatch(/<div data-done hidden>[\s\S]*<a class="btn" href="\/login\/">Log in free<\/a>\s*<a class="btn two" [^>]*>Open the free group<\/a><\/div>/); // the web app first
    expect(html).not.toMatch(/daily email starts|starts soon/);
  });
  it('never names the main site or the member app, in any file', () => {
    for (const [f, raw] of Object.entries(r.files)) {
      const body = JOIN.origin ? raw.split(JOIN.origin).join('') : raw; // its own address is allowed
      if (f === 'privacy/index.html') { expect(body.replace(/[a-z]+@hitmasterzk\.com/g, '')).not.toMatch(/hitmasterzk/i); continue; }
      expect([f, /hitmasterzk/i.test(body)]).toEqual([f, false]);
    }
    if (!JOIN.origin) expect(html).not.toMatch(/rel="canonical"|og:url/); // no address of its own unless the build is told one
  });
  it('loads nothing from outside with the page; the form posts to its own host', () => {
    expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+stylesheet|<iframe|@font-face|fbq|gtag|cloudflareinsights/);
    expect(html).toContain('data-ep="/lead"');
    expect(html).not.toMatch(/supabase/i);
    expect(r.files['_headers']).toMatch(/connect-src 'self'/);
    expect(html).toMatch(/inp\.addEventListener\('focus',load\)/);
  });
  it('has its own privacy page that says what is kept, why, and how to be removed', () => {
    const p = readable(r.files['privacy/index.html']);
    for (const s of ['What this page collects', 'Why', 'How to be removed', 'No email is sent yet', 'We do not sell the list']) expect(p).toContain(s);
  });
  it('open graph follows the same rules', () => {
    expect(html).toContain('<meta property="og:title" content="HitMaster ZK6: get on the list for the daily board email">');
    const og = /<meta property="og:description" content="([^"]*)"/.exec(html)![1];
    expect(lintWords('og', og)).toEqual([]);
    expect(r.assets['og.png']).toBeTruthy();
  });
});

describe('the join lint', () => {
  const bad = (s: string) => lintWords('t', s).map(f => f.rule);
  it('blocks every banned word, any price, Pro, payment and member counts', () => {
    for (const w of ['lottery', 'pick', 'picks', 'play', 'hit', 'hits', 'win', 'winning', 'bet', 'luck', 'jackpot', 'cash', 'edge', 'odds', 'overdue', 'due', 'hot', 'cold', 'trending', 'advantage']) expect([w, bad(`the ${w} here`).length > 0]).toEqual([w, true]);
    for (const s of ['$' + '4.99', 'Go Pro today', 'pay by card', '1,200 members', 'per month', 'checkout']) expect([s, bad(s).length > 0]).toEqual([s, true]);
    expect(bad('HitMaster posts six signals. 18+ only. 42 states. Unsubscribe any time.')).toEqual([]);
  });
  it('blocks a three-digit number, results and a board', () => {
    expect(bad('Today: 477')).toContain('no-three-digit-number');
    expect(bad('Florida results')).toContain('no-results');
    expect(bad('since 2026')).toEqual([]);
  });
  it('blocks the main site, the member app, test hosts, pixels and outside addresses', () => {
    const rules = (s: string) => lintCode('index.html', s, { joinOrigin: '' }).map(f => f.rule);
    for (const s of ['<a href="https://hitmasterzk.com/">', 'app.hitmasterzk.com', 'hitmasterzk.pages.dev', 'hitmasterzk-member.pages.dev', 'join.hitmasterzk.com']) expect([s, rules(s).includes('no-main-site-or-app')]).toEqual([s, true]);
    expect(lintCode('index.html', 'https://join.hitmasterzk.com/og.png', { joinOrigin: 'https://join.hitmasterzk.com' }).map(f => f.rule)).not.toContain('no-main-site-or-app');
    expect(rules('<script src="https://connect.facebook.net/en_US/fbevents.js">')).toEqual(expect.arrayContaining(['no-pixel-no-sdk', 'no-script-file', 'no-outside-address']));
    expect(rules('https://example.com/x')).toContain('no-outside-address');
    expect(rules(JOIN.freeGroup)).toEqual([]);
  });
  it('blocks any extra link on the page', () => {
    expect(lintPage('index.html', html.replace('</main>', '<a href="/more/">More</a></main>'), { index: false }).map(f => f.rule)).toContain('no-other-link');
  });
  it('the pass-through stores nothing and names no address of ours', () => {
    const fn = readFileSync(join(__dirname, '..', 'join/functions/lead.ts'), 'utf8');
    expect(fn).not.toMatch(/hitmasterzk|supabase\.co|console\./);
    expect(fn).toContain("origin !== new URL(request.url).origin");
  });
  it(COPY.h1 + ' — operator summary prints counts only', () => {
    const out = formatSummary([{ kind: 'total', key: 'all', n: 3 }, { kind: 'day', key: '2026-12-15', n: 3 }, { kind: 'stream', key: 'florida', n: 2 }, { kind: 'stream', key: '(none)', n: 1 }, { kind: 'source_tag', key: 'fb_group', n: 3 }, { kind: 'source_page', key: 'join', n: 3 }], 30);
    expect(out).toContain('WEB LEADS — total 3');
    expect(out).toMatch(/fb_group\s+3/);
    expect(out).not.toContain('@');
  });
});

describe('build guard (C4)', () => {
  it('a bot-check key of the wrong length stops the join build', () => {
    const keep = process.env.JOIN_TURNSTILE_SITE_KEY;
    try {
      process.env.JOIN_TURNSTILE_SITE_KEY = 'x'.repeat(35);
      expect(() => buildJoin({})).toThrow(/JOIN_TURNSTILE_SITE_KEY is 35 characters/);
      process.env.JOIN_TURNSTILE_SITE_KEY = 'y'.repeat(24);
      expect(() => buildJoin({})).not.toThrow();
    } finally { if (keep === undefined) delete process.env.JOIN_TURNSTILE_SITE_KEY; else process.env.JOIN_TURNSTILE_SITE_KEY = keep; }
  });
});
