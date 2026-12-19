/** FB-PLAN-1 (Ledger 12/17 1:50 PM): the public Page's comment prompt. CAPTION-FIX-2 (operator, 12/18): no line says when the free week closes. */
import { COMMENT_PROMPTS, commentPrompt, isWeekCloses, withCommentPrompt } from '../lib/social/commentPrompts';
import { lintCaption } from '../lib/social/brandLint';
import { buildBufferTexts } from '../lib/social/bufferPlan';
import { generateCaption, type CaptionData } from '../lib/social/captions';
import { stripWebApp, withWebApp } from '../lib/social/webAppCaption';

const DAY = '2026-12-19', CLOSES = 'The free week closes Dec 24 at 11:59 PM ET.';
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
  it('is recognised in old saved captions, and blocked everywhere', () => {
    for (const l of [CLOSES, 'The free week closes tonight at 11:59 PM ET.']) {
      expect(isWeekCloses(l)).toBe(true);
      for (const tier of [1, 2, 3, 4] as const) expect(lintCaption(l, tier).violations.map(v => v.rule)).toContain('no-week-closes');
    }
  });
});

describe('where they go', () => {
  const brief = (s: 'public' | 'free' | 'pro', open = true) => generateCaption('brief', s, { dateLabel: '12/19', dayISO: DAY, proWeekOpen: open } as CaptionData, 0);
  it('morning brief: the Page ends with a prompt; Page and Free carry the offer, never when it closes; the Pro room carries neither', () => {
    expect(isPrompt(last(brief('public')))).toBe(true); expect(isPrompt(last(brief('free')))).toBe(false); expect(isPrompt(last(brief('pro')))).toBe(false);
    for (const s of ['public', 'free'] as const) { expect(brief(s)).toMatch(/7 days of Pro free/); expect(brief(s)).not.toMatch(/closes/i); } expect(brief('pro')).not.toMatch(/free week|7 days of Pro/i);
    expect(brief('free', false) + brief('public', false)).not.toMatch(/free week/i);
  });
  it('reel captions: what goes on the Page gets a prompt, no two the same that day; the Pro cuts get no offer', () => {
    const cap = (kind: string) => withWebApp('The board is up.', { kind, proWeek: true, day: DAY, live: true });
    expect(isPrompt(last(cap('allday_public')))).toBe(true); expect(isPrompt(last(cap('allday_free')))).toBe(true); expect(isPrompt(last(cap('midday_free')))).toBe(false);
    const page = ['allday_public', 'allday_free', 'verify_public', 'verify_midday'].map(k => last(cap(k))); expect([...page, commentPrompt(DAY, 0)].filter(isPrompt)).toHaveLength(5); expect(new Set([...page, commentPrompt(DAY, 0)]).size).toBe(5);
    expect(cap('allday_free')).toContain('7 days of Pro free'); expect(cap('allday_free') + cap('allday_pro')).not.toMatch(/closes/i); expect(cap('allday_pro')).not.toContain('7 days');
    expect(stripWebApp(cap('allday_public'))).toBe('The board is up.');
  });
  it('Buffer: one prompt, last, on the Page text; none on Instagram or YouTube; an old saved closing line is cleared', () => {
    const caption = withWebApp('The board is up.', { kind: 'allday_public', proWeek: true, day: DAY, live: true }).replace('\nhitmasterzk.com', `\n${CLOSES}\nhitmasterzk.com`);
    expect(caption).toContain(CLOSES);
    const t = buildBufferTexts({ kind: 'allday_public', reel_date: DAY, caption }, { freeGroupUrl: 'https://www.facebook.com/groups/1', proWeekOpen: true }, DAY, true);
    expect(t.fbCaption.split('\n').filter(isPrompt)).toEqual([last(t.fbCaption)]); expect(t.fbCaption).not.toContain(CLOSES);
    for (const x of [t.igCaption, t.ytDescription!]) { expect(x.split('\n').some(isPrompt)).toBe(false); expect(x).not.toContain(CLOSES); }
    expect(t.lint.fb).toEqual({ ok: true, problems: [] });
  });
});
