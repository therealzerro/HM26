// MKT-109 (Ledger order 2026-12-15, Part 2) — the join host and its hard rules.
import { readFileSync } from 'fs';
import { join } from 'path';
import { buildJoin } from '../join/build';
import { COPY, JOIN } from '../join/config';
import { lintCode, lintPage, lintWords, readable } from '../join/lint';
import { formatSummary } from '../scripts/leads-summary';
import { lintText } from '../site/lint';
import { CONSENTS, JOIN_CONSENT_VERSION } from '../supabase/functions/_shared/webLead';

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
  it("leads with the account; the email list is the second, quieter choice (Ledger 12/17 11:45 AM)", () => {
    expect(html).toContain('<title>HitMaster ZK6: create your free account</title>');
    expect(html).toContain('<h1>Create your free HitMaster account</h1>');
    for (const line of [
      "Today's six, every state's results, and your own record.", 'Create my free account', 'Already have an account?',
      'Not ready for an account?', "Leave your email. We'll send you one scored board, then write when the daily email starts.",
      'Email address', 'Your state or province (optional)', 'Put me on the list', 'Free. Unsubscribe any time. 18 and over.',
      'A signal is one of the six combinations HitMaster posts each day. It is an entry on the record, not a prediction. HitMaster does not claim its signals are more likely to draw than any other combination.',
      '18+ only. Not affiliated with or endorsed by any state or provincial gaming agency.',
      "You're on the list. One scored board is coming to your email, and we'll write when the daily email starts.", 'Open the free group',
    ]) expect(text).toContain(line);
    expect(html.indexOf('href="/login/"')).toBeLessThan(html.indexOf('<form'));
    expect((html.match(/<(a|button)[^>]*class="btn"/g) ?? []).length).toBe(1);   // one filled button; the list's is outlined
    expect(html).toContain('<button type="submit" class="two btn">Put me on the list</button>');
    expect(text).not.toMatch(/one email a day|daily board email\.$|get on the list/i);   // no list email is sent today
    expect(html).toContain(`data-consent="${JOIN_CONSENT_VERSION}"`);
    expect(CONSENTS[JOIN_CONSENT_VERSION]).toBe(`${COPY.list} ${COPY.consent}`);   // what is stored is what was shown
  });
  it('links only to the free group (once, shown after submit), the public record (JOIN-PROOF-1) and to its own front, log-in and privacy pages', () => {
    const hrefs = [...html.matchAll(/<a\b[^>]*href="([^"]*)"/g)].map(m => m[1]);
    expect(hrefs.sort()).toEqual(['/', '/login/', '/login/', '/login/' /* BEST-BOARD-1: the proof card's ask */, '/login/?mode=signin', '/privacy/', JOIN.freeGroup, JOIN.record].sort());
    expect(html).toMatch(/<div data-done hidden>[\s\S]*Open the free group<\/a>\s*<p class="x"><a data-acc href="\/login\/">Create your free account<\/a><\/p><\/div>/);   // after the form: the account as a plain link
    expect(html).toContain("'src='+(src||'join_front')");   // the two doors are counted apart
  });
  it('never names the main site or the member app, in any file: but for the proof card\'s two addresses, on the front page only (JOIN-PROOF-1)', () => {
    for (const [f, raw] of Object.entries(r.files)) {
      const body = JOIN.origin ? raw.split(JOIN.origin).join('') : f === 'index.html' ? raw.replace(`"${JOIN.record}"`, '').replace(`"${JOIN.proof}"`, '') : f === '_headers' ? raw.replace("connect-src 'self' https://hitmasterzk.com;", '') : raw; // its own address is allowed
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
    for (const s of ['What this page collects', 'Why', 'How to be removed', 'Every email carries an Unsubscribe link.', 'We do not sell the list']) expect(p).toContain(s);
  });
  it('open graph follows the same rules', () => {
    expect(html).toContain('<meta property="og:title" content="HitMaster ZK6: create your free account">');
    const og = /<meta property="og:description" content="([^"]*)"/.exec(html)![1];
    expect(lintWords('og', og)).toEqual([]);
    expect(r.assets['og.png']).toBeTruthy();
  });
});

describe('the join lint', () => {
  it("the words follow the site's law, no stricter (the operator, 12/17: \"Lift the wording limits on the join page.\")", () => {
    for (const s of ["Get 7 days of Pro free", 'No card.', "every state's results", '18+. Play responsibly.', 'Florida Pick 3']) expect([s, lintWords('t', s)]).toEqual([s, []]);
    for (const s of ['winning picks', 'a lucky number', 'guaranteed', 'your best bet', 'overdue numbers', 'every board, every morning, before the draw']) expect([s, lintWords('t', s).length > 0]).toEqual([s, true]);
    for (const s of ['winning picks', 'overdue numbers', '7 days of Pro free']) expect(lintWords('t', s).map(f => f.rule)).toEqual(lintText('t', 'join', s).map(f => f.rule));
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
