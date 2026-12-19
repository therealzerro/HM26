/**
 * HELPLINE-1 and WTP-RULE-1 (Ledger 12/17 9:55 PM ET, the operator's two orders).
 *  - The helpline is 1-800-MY-RESET, from one constant; the old number is printed nowhere and the public lints refuse it.
 *  - "Where to play" is never on a public surface: the site, the join page, a caption, a share picture, an email.
 *    Inside the web app, for a signed-in member, it may stand (the tool itself, and the Pro offer at the end of the funnel).
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { HELPLINE, HELPLINE_DIGITS, HELPLINE_OLD, HELPLINE_TEL } from '../constants/helpline';
import { PLAIN_HELP_LINE, PLAIN_HELP_URL } from '../constants/plainLines';
import { BUDGET_COPY } from '../constants/memberBudgetCopy';
import { WHERE_PLAY_COPY } from '../constants/wherePlay';
import { PRO_LADDER_LINES, FREE_LADDER_LINES } from '../constants/ladder';
import { PUBLIC_ONLY, lintCaption } from '../lib/social/brandLint';
import { VERBATIM, lintText } from '../site/lint';
import { buildSite } from '../site/build';
import { buildJoin } from '../join/build';
import { OG_HTML, OG_LOGIN_HTML } from '../join/render';
import { lintWords, readable } from '../join/lint';

const fixtures = join(__dirname, '..', 'site', 'fixtures', 'sample.json');
const old = () => new RegExp(HELPLINE_OLD.source, 'i');
const sitePages = (): [string, string][] => Object.entries(buildSite({ now: new Date('2026-12-14T12:00:00-05:00'), fixtures }).files).filter(([f]) => f.endsWith('.html')) as [string, string][];
const wtp = (s: string) => lintText('t', 'body', s).filter(f => f.rule === 'no-where-to-play-public');

describe('HELPLINE-1: one number, one place', () => {
  test('the number, its digits and what a tap dials agree', () => {
    expect(HELPLINE).toBe('1-800-MY-RESET');
    expect(HELPLINE_DIGITS).toBe('1-800-697-3738');
    expect(HELPLINE_TEL).toBe('tel:+18006973738');
    // MY-RESET on a keypad: 6 9 - 7 3 7 3 8
    const keys: Record<string, string> = { A: '2', B: '2', C: '2', D: '3', E: '3', F: '3', G: '4', H: '4', I: '4', J: '5', K: '5', L: '5', M: '6', N: '6', O: '6', P: '7', Q: '7', R: '7', S: '7', T: '8', U: '8', V: '8', W: '9', X: '9', Y: '9', Z: '9' };
    expect(HELPLINE.replace(/[A-Z]/g, c => keys[c]).replace(/\D/g, '')).toBe(HELPLINE_DIGITS.replace(/\D/g, ''));
    expect(HELPLINE_TEL.replace(/\D/g, '')).toBe(HELPLINE_DIGITS.replace(/\D/g, ''));
  });
  test('every printed line carries it, and the link dials', () => {
    expect(PLAIN_HELP_LINE).toBe('18+. Play responsibly. Help: 1-800-MY-RESET.');
    expect(PLAIN_HELP_URL).toBe(HELPLINE_TEL);
    expect(BUDGET_COPY.helpLine).toContain(HELPLINE);
    expect(VERBATIM.helpline).toBe('If gambling is a problem for you or someone you know, call 1-800-MY-RESET.');
  });
  test('the old number is in no source file that prints words', () => {
    for (const f of ['constants/plainLines.ts', 'constants/memberBudgetCopy.ts', 'site/render.ts', 'site/lint.ts', 'join/render.ts', 'join/config.ts', 'components/member/PlainLines.tsx',
      'components/member/MemberBudget.tsx', 'lib/mail1.ts', 'console/copy.ts', 'constants/memberCopy.ts', 'constants/captionBanks.v2.json', 'scripts/reel-captions.ts'])
      expect([f, old().test(readFileSync(join(__dirname, '..', f), 'utf8'))]).toEqual([f, false]);
  });
  test('the public lints refuse the old number', () => {
    expect(lintText('t', 'body', 'Help: 1-800-GAMBLER').map(f => f.rule)).toContain('old-helpline');
    expect(lintText('t', 'body', 'Call 1 800 gambler today').map(f => f.rule)).toContain('old-helpline');
    for (const tier of [1, 2, 3, 4] as const) expect(lintCaption('Help: 1-800-GAMBLER', tier).violations.map(v => v.rule)).toContain('old-helpline');
    expect(lintText('t', 'body', PLAIN_HELP_LINE)).toEqual([]);
  });
  test('the built site and join page print the new number on every page that had the old one, with a link that dials', () => {
    const pages = sitePages();
    expect(pages.length).toBeGreaterThan(10);
    for (const [file, html] of pages) {
      expect([file, old().test(html)]).toEqual([file, false]);
      expect([file, html.includes(VERBATIM.helpline)]).toEqual([file, true]);
    }
    const withPlain = pages.filter(([, html]) => html.includes('Play responsibly.'));
    expect(withPlain.length).toBeGreaterThan(0);
    for (const [, html] of withPlain) expect(html).toContain(`<a href="${HELPLINE_TEL}">Help: ${HELPLINE}</a>`);
    const j = buildJoin({ proWeek: true });
    for (const [file, html] of Object.entries(j.files)) expect([file, old().test(html)]).toEqual([file, false]);
    expect(j.files['index.html']).toContain(`<a href="${HELPLINE_TEL}">Help: ${HELPLINE}</a>`);
  });
});

describe('WTP-RULE-1: "where to play" is never on a public surface', () => {
  test('the rule catches the benefit however it is worded, and lets "how to play" through', () => {
    for (const s of ['Where to play online', 'See where to play in your state', 'where you can play', 'Every state: how to play, and where to play online', 'Play online today', 'our where-to-play link'])
      expect([s, wtp(s).length > 0]).toEqual([s, true]);
    for (const s of ['How to play in every state', 'Pattern Explorer, the Budget Planner, and how to play in every state', 'Play responsibly.', 'Every play you logged, kept and graded'])
      expect([s, wtp(s)]).toEqual([s, []]);
  });
  test('captions on every tier are refused', () => {
    for (const tier of [1, 2, 3, 4] as const) expect(lintCaption('Pro shows you where to play online.', tier).violations.map(v => v.rule)).toContain('no-where-to-play-public');
  });
  test('no page of the sample site says it, home and /pro/ among them (the real build runs the same rule on every page)', () => {
    const pages = sitePages();
    for (const [file, html] of pages) expect([file, wtp(readable(html))]).toEqual([file, []]);
    expect(pages.map(([f]) => f)).toEqual(expect.arrayContaining(['index.html', 'pro/index.html']));
  });
  test('no page of the join host says it, with the Pro week open or closed; nor do its two share pictures', () => {
    for (const proWeek of [true, false]) for (const [file, html] of Object.entries(buildJoin({ proWeek }).files)) if (file.endsWith('.html'))
      expect([file, lintWords(file, readable(html)).filter(f => f.rule === 'no-where-to-play-public')]).toEqual([file, []]);
    for (const html of [OG_HTML, OG_LOGIN_HTML]) expect(wtp(readable(html))).toEqual([]);
  });
  test('the public ladder lines (site /pro/, join, emails) do not say it', () => {
    for (const s of [...PRO_LADDER_LINES, ...FREE_LADDER_LINES]) expect([s, wtp(s)]).toEqual([s, []]);
  });
  test('inside the web app the tool keeps its own words: this rule is public-only', () => {
    expect(WHERE_PLAY_COPY.wordsDefault).toBe('Where to play online');
    expect(PUBLIC_ONLY.map(r => r.rule)).toEqual(['no-where-to-play-public', 'old-opening-time', 'old-helpline']);
    // scripts/check-brand-voice.ts scans the app and must not take the public-only list
    expect(readFileSync(join(__dirname, '..', 'scripts', 'check-brand-voice.ts'), 'utf8')).not.toContain('PUBLIC_ONLY');
  });
});
