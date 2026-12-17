/** FB-PLAN-1 (Ledger 12/17 1:50 PM): the public Page's comment prompt, and the line that says when the free week closes. */
import { COMMENT_PROMPTS, commentPrompt, isWeekCloses, weekCloses, withCommentPrompt } from '../lib/social/commentPrompts';
import { lintCaption } from '../lib/social/brandLint';
import { buildBufferTexts } from '../lib/social/bufferPlan';
import { generateCaption, type CaptionData } from '../lib/social/captions';
import { stripWebApp, withWebApp } from '../lib/social/webAppCaption';

const W = { open: true, ends_at: '2026-12-25T04:59:00+00:00' }, DAY = '2026-12-19', CLOSES = 'The free week closes Dec 24 at 11:59 PM ET.';
const last = (t: string) => t.trim().split('\n').pop()!;
const isPrompt = (l: string) => (COMMENT_PROMPTS as readonly string[]).includes(l);

describe('the bank', () => {
  it('at least ten, each a question, each clean on the strictest list, none about which numbers will draw', () => {
    expect(new Set(COMMENT_PROMPTS).size).toBeGreaterThanOrEqual(10);
    for (const p of COMMENT_PROMPTS) {
      expect([p, lintCaption(p, 1).violations]).toEqual([p, []]);
      expect(p).toMatch(/\?$/);
      expect(p).not.toMatch(/\b(numbers?|digits|combo|predict|guess|think|will|tonight)\b/i);
    }
  });
  it('a new one every day, the bank used up before one returns; two posts of one day differ', () => {
    const days = COMMENT_PROMPTS.map((_, i) => commentPrompt(new Date(Date.UTC(2026, 11, 18 + i)).toISOString().slice(0, 10)));
    expect(new Set(days).size).toBe(COMMENT_PROMPTS.length);
    expect(new Set([0, 1, 2, 3, 4, 5].map(o => commentPrompt(DAY, o))).size).toBe(6);
  });
  it('never two prompts', () => { const t = withCommentPrompt(withCommentPrompt('A post.', DAY), DAY, 3); expect(t.split('\n').filter(isPrompt)).toHaveLength(1); });
});

describe('when the free week closes', () => {
  it('the date, then "tonight" on the last day, then nothing', () => {
    expect(weekCloses(W, new Date('2026-12-19T15:00:00Z'))).toBe(CLOSES);
    expect(weekCloses(W, new Date('2026-12-24T04:59:00Z'))).toBe(CLOSES);   // still Dec 23 in New York
    expect(weekCloses(W, new Date('2026-12-24T05:00:00Z'))).toBe('The free week closes tonight at 11:59 PM ET.');
    expect(weekCloses(W, new Date('2026-12-25T04:59:00Z'))).toBe('');
    for (const w of [null, undefined, { open: false, ends_at: W.ends_at }, { open: true, ends_at: null }, { open: true, ends_at: 'x' }]) expect(weekCloses(w, new Date('2026-12-19T15:00:00Z'))).toBe('');
    for (const l of [CLOSES, 'The free week closes tonight at 11:59 PM ET.']) { expect(isWeekCloses(l)).toBe(true); expect(lintCaption(l, 1).violations).toEqual([]); }
  });
});

describe('where they go', () => {
  const brief = (s: 'public' | 'free' | 'pro', open = true) => generateCaption('brief', s, { dateLabel: '12/19', dayISO: DAY, proWeekOpen: open, weekCloses: open ? CLOSES : '' } as CaptionData, 0);
  it('morning brief: the Page ends with a prompt; Page and Free carry the closing line; the Pro room carries neither', () => {
    expect(isPrompt(last(brief('public')))).toBe(true); expect(isPrompt(last(brief('free')))).toBe(false); expect(isPrompt(last(brief('pro')))).toBe(false);
    expect(brief('public')).toContain(CLOSES); expect(brief('free')).toContain(CLOSES); expect(brief('pro')).not.toMatch(/free week|7 days of Pro/i);
    expect(brief('free', false) + brief('public', false)).not.toMatch(/free week/i);
  });
  it('reel captions: the public cuts only get a prompt, the Pro cuts get no offer', () => {
    const cap = (kind: string) => withWebApp('The board is up.', { kind, proWeek: true, closes: CLOSES, day: DAY, live: true });
    expect(isPrompt(last(cap('allday_public')))).toBe(true); expect(isPrompt(last(cap('allday_free')))).toBe(false);
    expect(cap('allday_free')).toContain(CLOSES); expect(cap('allday_pro')).not.toContain(CLOSES);
    expect(stripWebApp(cap('allday_public'))).toBe('The board is up.');
  });
  it('Buffer: one prompt, last, on the Page text; none on Instagram or YouTube; the closing line on the Page text', () => {
    const caption = withWebApp('The board is up.', { kind: 'allday_public', proWeek: true, closes: CLOSES, day: DAY, live: true });
    const t = buildBufferTexts({ kind: 'allday_public', reel_date: DAY, caption }, { freeGroupUrl: 'https://www.facebook.com/groups/1', proWeekOpen: true, weekCloses: CLOSES }, DAY, true);
    expect(t.fbCaption.split('\n').filter(isPrompt)).toEqual([last(t.fbCaption)]); expect(t.fbCaption.split(CLOSES)).toHaveLength(2);
    for (const x of [t.igCaption, t.ytDescription!]) { expect(x.split('\n').some(isPrompt)).toBe(false); expect(x).not.toContain(CLOSES); }
    expect(t.lint.fb).toEqual({ ok: true, problems: [] });
  });
});
