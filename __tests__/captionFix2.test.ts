/** CAPTION-FIX-2 (Ledger 12/18 7:40 AM ET): every reel caption template, rendered, against the rules of the order. */
import { buildReelCaption } from '../scripts/reel-captions';
import { withWebApp, webAppBlock, stripWebApp } from '../lib/social/webAppCaption';
import { lintCaption, type SocialTier } from '../lib/social/brandLint';
import { SOCIAL_PRO_URL } from '../constants/proOffer';
import { commentPrompt, isCommentPrompt } from '../lib/social/commentPrompts';

const KINDS: [string, SocialTier][] = [['allday_pro', 4], ['midday_pro', 4], ['evening_pro', 4], ['verify_pro', 4], ['allday_free', 2], ['midday_free', 2], ['evening_free', 2],
  ['verify', 2], ['verify_midday', 2], ['allday_public', 1], ['verify_public', 1], ['record_public', 1]];
const R = (v: number, straightJx: string[], boxJx: string[]): any => ({ date: '2026-12-17', totalSignals: 18, verifiedCount: v, straightJx, boxJx, verified30d: 90, straightEvents: [], matchJx: [] });
const RECEIPTS = [null, R(0, [], []), R(1, ['GA'], []), R(2, [], ['NJ', 'AR']), R(8, ['GA'], ['AR', 'ID', 'NJ', 'SC', 'TN']), R(9, ['GA', 'TX'], ['AR', 'ID', 'NJ'])];
const SD: any[] = [null, { elapsed: '7h 39m', straights: 0, straightBoard: null }, ...(['midday', 'allday', 'both'] as const).flatMap(b => [1, 2, 3].map(n => ({ elapsed: '7h 39m', straights: n, straightBoard: b })))];
const REC: any = { days: 30, of: 30, exact: 9, juris: 42, range: 'NOV 18 – DEC 17' };
/** Every template: thirteen days run through a family of twelve. */
const render = (kind: string): string[] => {
  const out = new Set<string>();
  for (let i = 0; i < 13; i++) {
    const day = new Date(Date.UTC(2026, 11, 18 + i)).toISOString().slice(0, 10);
    for (const r of RECEIPTS) for (const sd of kind === 'verify_midday' ? SD : [null]) for (const rec of kind === 'record_public' ? [null, REC] : [null])
      out.add(withWebApp(buildReelCaption(kind as any, day, r, sd, rec).replace(/\{free_group_url\}/g, 'https://www.facebook.com/groups/3851453614997541').replace(/\{pro_url\}/g, SOCIAL_PRO_URL), { kind, proWeek: true, day, live: true }));
  }
  return [...out];
};
const BANNED: [string, RegExp][] = [
  ['the free week closing line', /free week closes|closes Dec/i],
  ['a count of matches', /\b(?:\d+|one|two|three|four|five|six|multiple|several|a stack of)\s+(?:of\s+\d+\s+)?(?:signals?\s+)?(?:dead-on\s+)?(?:verified|matched|match(?:es)?|straight match(?:es)?|exact orders?)\b|×\d|\b\d+\s*(?:\/|of)\s*\d+\s+(?:signals|verified)|\band \d+ more\b/i],
  ['a grading time', /sunup|graded (?:tomorrow|by morning|overnight|every)|graded in the open tomorrow|every morning after/i],
  ['always, every morning or daily', /\balways\b|\bevery (?:single )?morning\b|\bdaily\b|\bevery day\b/i],
  ['the community', /\bcommunity\b/i],
  ['18+', /18\+/], ['where to play', /where to play/i], ['an ampersand place count', /states & provinces|40\+/],
  ["the old Members' board line", /Members' board|email you subscribed with/],
];

describe.each(KINDS)('%s', (kind, tier) => {
  const all = render(kind);
  it('every template is clean at its tier and against the order', () => {
    expect(all.length).toBeGreaterThanOrEqual(8);
    for (const c of all) {
      expect([c, lintCaption(c, tier, { webApp: true }).violations.filter(v => v.blocking).map(v => v.rule)]).toEqual([c, []]);
      for (const [name, re] of BANNED) expect([name, c, re.exec(c.replace(/\b\d{1,2}\/\d{1,2}\b/g, 'DATE'))?.[0] ?? null]).toEqual([name, c, null]);   // 12/17 is a date, not a count
      expect([c, /\$|\/mo\b/.test(c)]).toEqual([c, false]);
    }
  });
  it('ends with its block', () => {
    for (const c of all) {
      const body = c.split('\n').filter(l => !isCommentPrompt(l) && !/^#/.test(l)).join('\n').trim();
      expect(body.endsWith(webAppBlock({ proRoom: tier === 4, proWeek: true }) + '/' + /\/([a-z]{2}w?\d{4})$/.exec(body)?.[1])).toBe(true);   // CONTENT-LEDGER-1: the post's own short code
      expect(stripWebApp(c)).not.toMatch(/hitmasterzk/i);
    }
  });
});

it('the two blocks, word for word', () => {
  expect(webAppBlock({ proRoom: true, proWeek: true })).toBe('Your Pro is on in the HitMaster app. Sign in with the email on your Facebook subscription and Pro turns on by itself. If you see Free, tap "I subscribed on Facebook" in your account and we match it by hand.\napp.hitmasterzk.com');
  expect(webAppBlock({ proRoom: false, proWeek: true })).toBe("The HitMaster web app is open. Sign in free: today's six, every state's results, and your own record.\n7 days of Pro free. No card. Ends by itself.\nhitmasterzk.com");
});
it('the app address passes in a Pro room caption only, typed plainly, with the switch on', () => {
  const ok = (t: string, tier: SocialTier, webApp = true) => lintCaption(t, tier, { webApp }).ok;
  expect(ok('Sign in.\napp.hitmasterzk.com', 4)).toBe(true);
  for (const tier of [1, 2, 3] as const) expect(ok('Sign in.\napp.hitmasterzk.com', tier)).toBe(false);
  expect(ok('Sign in.\napp.hitmasterzk.com', 4, false)).toBe(false);
  expect(ok('Sign in.\napp.hitmasterzk.com/pro', 4)).toBe(false);
  expect(ok('Sign in.\njoin-app.hitmasterzk.com', 4)).toBe(false);
});
it('the old Pro line still leaves a saved caption', () => {
  expect(stripWebApp("Body.\n\nThe HitMaster web app is open. Sign in with the email you subscribed with: today's boards, every state's results, and your own record.\nhitmasterzk.com")).toBe('Body.');
  expect(commentPrompt('2026-12-18', 2)).toBeTruthy();
});
